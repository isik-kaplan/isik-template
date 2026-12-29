"""Whatever order and however often a store's events come, each thing that happened is told at most once; and a trial's
reminder goes only to somebody whose trial is about to be charged for."""

import contextlib
from datetime import UTC, datetime, timedelta

import pytest
from django.db import transaction
from django.test import Client
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.inbound.pipeline import process
from isik.django.apps.notifications.kinds import rendered, text_of
from isik.django.apps.tasks.declarations import NOTHING_DONE
from isik.django.scheduling import declared_tasks

from apps.billing.models import InboundEvent, Subscription
from apps.billing.tasks import remind_of_trials_ending
from apps.billing.templatetags.moments import until
from apps.common.links import api_path
from apps.common.time_zones import zone_named
from apps.notifications.kinds import BILLING_KINDS
from apps.notifications.models import InboxItem, Notice
from apps.users.models.user import User
from conftest import declare_switched_tasks, deliver_waiting_notices


START = datetime(2031, 1, 1, tzinfo=UTC)
FAILED, UNPAID = ("BILLING_ISSUE", None), ("CANCELLATION", "BILLING_ERROR")
GIVEN_BACK, TAKEN_AWAY = ("CANCELLATION", "CUSTOMER_SUPPORT"), ("EXPIRATION", "CUSTOMER_SUPPORT")
LAPSED, PAUSED, RENEWED = ("EXPIRATION", "UNSUBSCRIBE"), ("EXPIRATION", "SUBSCRIPTION_PAUSED"), ("RENEWAL", None)
TOLD_AS = {
    FAILED: "payment_failed",
    UNPAID: "payment_failed",
    GIVEN_BACK: "refunded",
    TAKEN_AWAY: "refunded",
    LAPSED: "ended",
    PAUSED: None,
    RENEWED: None,
}


@contextlib.contextmanager
def _rolled_back():
    with transaction.atomic():
        yield
        transaction.set_rollback(True)


def _arrives(number, kind, reason, hour, app_user_id, **fields):
    event = {
        "id": f"event-{number}",
        "type": kind,
        "app_user_id": app_user_id,
        "original_transaction_id": "subscription-1",
        "transaction_id": "purchase-1",
        "product_id": "pro",
        "store": "APP_STORE",
        "expiration_at_ms": int((START + timedelta(days=30)).timestamp() * 1000),
        "event_timestamp_ms": int((START + timedelta(hours=hour)).timestamp() * 1000),
        "cancel_reason" if kind == "CANCELLATION" else "expiration_reason": reason,
        **fields,
    }
    written = InboundEvent.objects.create(
        source="revenuecat", event_id=event["id"], event_type=kind, payload={"event": event}
    )
    assert process(None, str(written.pk)).last_error == ""


@pytest.mark.django_db
@given(
    events=st.lists(st.tuples(st.sampled_from(list(TOLD_AS)), st.integers(0, 5)), max_size=6),
    known=st.booleans(),
    enabled=st.booleans(),
)
@example(events=[(FAILED, 1), (UNPAID, 2), (GIVEN_BACK, 3), (TAKEN_AWAY, 4)], known=True, enabled=True)
@example(events=[(LAPSED, 3), (GIVEN_BACK, 2), (FAILED, 1), (PAUSED, 4)], known=True, enabled=True)
@example(events=[(GIVEN_BACK, 1), (LAPSED, 2)], known=True, enabled=True)
@example(events=[(LAPSED, 3), (GIVEN_BACK, 4)], known=False, enabled=True)
@example(events=[(LAPSED, 3)], known=True, enabled=False)
def test_each_thing_that_happened_to_a_purchase_is_told_once(settings, events, known, enabled):
    settings.BILLING_ENABLED = enabled
    with _rolled_back():
        person = User.objects.create_user(username="alice", email="alice@example.test")
        for number, (happened, hour) in enumerate(events):
            _arrives(number, *happened, hour, str(person.pk) if known else "$RCAnonymousID:1")

        notices = Notice.objects.filter(kind__name="subscription_changed")
        told = list(notices.values_list("variant", flat=True))

        expected, newest = [], 0
        for happened, hour in events if known and enabled else []:
            variant, late, newest = TOLD_AS[happened], hour < newest, max(hour, newest)
            if variant is None or variant in expected or (late and variant != "refunded"):
                continue
            if not (variant == "ended" and "refunded" in expected):
                expected.append(variant)
        assert sorted(told) == sorted(expected)
        deliver_waiting_notices()
        for item in InboxItem.objects.filter(kind__name="subscription_changed"):
            said = rendered(text_of(item.kind.name).message, item.payload["data"], item.variant)
            assert settings.PROJECT_NAME in said


UPDATES = {
    ("INITIAL_PURCHASE", "NORMAL"): "started",
    ("INITIAL_PURCHASE", "TRIAL"): None,
    ("PRODUCT_CHANGE", "NORMAL"): "switched",
    ("CANCELLATION", "NORMAL"): "cancelled",
    ("CANCELLATION", "TRIAL"): "trial_cancelled",
    ("UNCANCELLATION", "NORMAL"): None,
    ("SUBSCRIPTION_EXTENDED", "NORMAL"): None,
}


@pytest.mark.django_db
@given(event=st.sampled_from(sorted(UPDATES)), minutes=st.none() | st.integers(-60, 60).filter(bool))
@example(event=("CANCELLATION", "TRIAL"), minutes=60)
@example(event=("INITIAL_PURCHASE", "NORMAL"), minutes=60)
@example(event=("INITIAL_PURCHASE", "NORMAL"), minutes=None)
@example(event=("PRODUCT_CHANGE", "NORMAL"), minutes=-60)
def test_a_change_of_plan_is_told_only_while_the_plan_still_runs(event, minutes):
    (kind, period), now = event, timezone.now()
    ends = None if minutes is None else int((now + timedelta(minutes=minutes)).timestamp() * 1000)
    with _rolled_back():
        person = User.objects.create_user(username="alice", email="alice@example.test")
        _arrives(1, kind, None, 0, str(person.pk), period_type=period, expiration_at_ms=ends)

        told = Notice.objects.filter(kind__name="subscription_updated").values_list("variant", flat=True)
        assert list(told) == ([UPDATES[event]] if UPDATES[event] and (minutes or 0) > 0 else [])


@pytest.mark.django_db
@given(
    minutes=st.integers(-60, 48 * 60).filter(lambda minutes: minutes not in (0, 24 * 60)),
    renews=st.booleans(),
    in_trial=st.booleans(),
    enabled=st.booleans(),
    turns_first=st.booleans(),
)
@example(minutes=20 * 60, renews=True, in_trial=True, enabled=True, turns_first=False)
@example(minutes=20 * 60, renews=True, in_trial=True, enabled=True, turns_first=True)
@example(minutes=20 * 60, renews=True, in_trial=True, enabled=False, turns_first=False)
def test_only_a_trial_about_to_be_charged_for_is_reminded_of_and_once(
    settings, minutes, renews, in_trial, enabled, turns_first
):
    settings.BILLING_ENABLED = enabled
    with _rolled_back():
        person = User.objects.create_user(username="alice", email="alice@example.test")
        ends = timezone.now() + timedelta(minutes=minutes)
        Subscription.objects.create(
            holder=person,
            reference="subscription-1",
            product="pro",
            renews=renews,
            in_trial=in_trial,
            billing_issue=False,
            expires_at=ends,
            last_event_at=START,
        )

        due = enabled and renews and in_trial and 0 < minutes < 24 * 60
        assert (remind_of_trials_ending(), remind_of_trials_ending()) == (1 if due else NOTHING_DONE, NOTHING_DONE)
        if turns_first:
            Subscription.objects.update(in_trial=False)
        deliver_waiting_notices()
        items = InboxItem.objects.filter(kind__name="trial_ending")
        assert [item.user for item in items] == ([person] if due and not turns_first else [])
        for item in items:
            said = rendered(text_of(item.kind.name).message, item.payload["data"], item.variant)
            assert until({"until": ends.isoformat()}) in said


@pytest.mark.django_db
@pytest.mark.parametrize("enabled", [True, False])
def test_the_settings_page_offers_the_subscription_kinds_only_while_billing_is_on(settings, enabled):
    settings.BILLING_ENABLED = enabled
    client = Client()
    with _rolled_back():
        client.force_login(User.objects.create_user(username="alice", email="alice@example.test"))

        offered = {entry["kind"] for entry in client.get(api_path("notifications:kinds-list")).json()}

        assert offered & BILLING_KINDS == (BILLING_KINDS if enabled else set())


@pytest.mark.parametrize("enabled", [True, False])
def test_the_reminder_is_scheduled_only_while_billing_is_on(monkeypatch, settings, enabled):
    settings.BILLING_ENABLED = enabled
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

    assert ("remind_of_trials_ending" in declared_tasks()) is enabled


# A day short of either end of the calendar, which no zone may leave.
@given(
    at=st.datetimes(datetime(1, 1, 2), datetime(9999, 12, 30), timezones=st.just(UTC)),
    zone=st.timezone_keys(allow_prefix=False) | st.text(max_size=5),
)
@example(at=START, zone="")
def test_an_end_says_its_year_there_and_its_zone(at, zone):
    written, known = until({"until": at.isoformat(), "time_zone": zone}), zone_named(zone)

    assert str(at.astimezone(known or UTC).year) in written
    assert written.endswith(f" {known.key.replace('_', ' ') if known else 'UTC'}")
