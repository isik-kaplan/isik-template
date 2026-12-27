"""The day before a free trial becomes a paid plan, the person hears so: once, and never too late to matter."""

from datetime import UTC, datetime, timedelta

import pytest
from django.core import mail
from django.utils import timezone
from isik.django.apps.notifications.kinds import get_kind, rendered, text_of
from isik.django.apps.tasks.declarations import NOTHING_DONE
from isik.django.scheduling import Source, StaffMay, declared_tasks

from apps.billing import trials
from apps.billing.models import InboundEvent, Subscription
from apps.billing.tasks import remind_of_trials_ending
from apps.billing.templatetags.moments import moment
from apps.notifications.models import InboxItem, Notice
from apps.users.models.user import User
from conftest import declare_switched_tasks, deliver_waiting_notices


NOW = datetime(2031, 1, 1, 12, tzinfo=UTC)
SECOND = timedelta(seconds=1)
CANCEL = {
    "APP_STORE": "To cancel, open Settings on your iPhone, tap your name, then Subscriptions, and choose {site}.",
    "PLAY_STORE": "To cancel, open the Google Play app, tap your profile picture, then Payments & subscriptions, then "
    "Subscriptions, and choose {site}.",
    None: "To cancel, open your subscriptions in the store where you started the trial.",
}


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    """The reminder's own clock, moved by calling it."""

    def at(moment):
        monkeypatch.setattr(trials, "timezone", type("Clock", (), {"now": staticmethod(lambda: moment)}))

    at(NOW)
    return at


def _trial(holder, *, reference="subscription-1", ends_in=timedelta(hours=20), **fields):
    return Subscription.objects.create(
        **{
            "holder": holder,
            "reference": reference,
            "product": "pro",
            "renews": True,
            "in_trial": True,
            "billing_issue": False,
            "expires_at": NOW + ends_in,
            "last_event_at": NOW,
            **fields,
        }
    )


def _sold_by(store, *, reference="subscription-1", ago=0):
    event = {"original_transaction_id": reference, "store": store}
    return InboundEvent.objects.create(
        source="revenuecat", payload={"event": event}, received_at=timezone.now() - timedelta(days=ago)
    )


def _reminded():
    return list(Notice.objects.filter(kind__name="trial_ending").order_by("occurred_at", "pk"))


@pytest.mark.django_db
def test_a_trial_is_reminded_of_once(alice):
    trial = _trial(alice)
    _sold_by("APP_STORE")

    assert (remind_of_trials_ending(), remind_of_trials_ending()) == (1, NOTHING_DONE)
    (notice,) = _reminded()
    assert notice.snapshot == {
        "user": str(alice.pk),
        "subscription": "subscription-1",
        "until": trial.expires_at.isoformat(),
        "store": "APP_STORE",
    }


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("ends_in", "sent"),
    [(timedelta(days=1) + SECOND, 0), (timedelta(days=1), 1), (SECOND, 1), (timedelta(0), 0), (-SECOND, 0)],
)
def test_it_goes_within_the_last_day_and_never_once_the_trial_is_over(alice, ends_in, sent):
    _trial(alice, ends_in=ends_in)

    assert trials.remind() == sent


@pytest.mark.django_db
@pytest.mark.parametrize("fields", [{"renews": False}, {"in_trial": False}, {"expires_at": None}])
def test_a_trial_cancelled_or_already_paid_for_is_left_alone(alice, fields):
    _trial(alice, **fields)

    assert trials.remind() == 0


@pytest.mark.django_db
def test_a_trial_the_store_extended_is_told_of_again_for_its_new_end(alice, clock):
    trial = _trial(alice)
    trials.remind()
    Subscription.objects.update(expires_at=trial.expires_at + timedelta(days=3))
    assert trials.remind() == 0

    clock(NOW + timedelta(days=3))
    assert trials.remind() == 1


@pytest.mark.django_db
def test_one_already_told_does_not_keep_the_next_from_hearing(alice):
    _trial(alice)
    trials.remind()
    for name in ("bob", "carol"):
        other = User.objects.create_user(username=name, email=f"{name}@example.test")
        _trial(other, reference=name, ends_in=timedelta(hours=21))

    assert trials.remind() == 2


@pytest.mark.django_db
def test_the_store_is_the_latest_one_its_events_name():
    _sold_by("PLAY_STORE", ago=2)
    _sold_by("APP_STORE", ago=1)
    _sold_by(None)
    _sold_by("STRIPE", reference="subscription-2")

    assert trials.stores_of(["subscription-1", "subscription-3"]) == {"subscription-1": "APP_STORE"}


@pytest.mark.django_db
@pytest.mark.parametrize("store", CANCEL)
def test_it_says_when_and_how_to_cancel_in_their_store_alone(alice, settings, store):
    _trial(alice)
    if store:
        _sold_by(store)

    trials.remind()
    deliver_waiting_notices()

    happens = (
        f"Your {settings.PROJECT_NAME} free trial ends on Jan. 2, 2031, 8 a.m. UTC. It then becomes a paid "
        "subscription, and the store charges you for it."
    )
    to_do = "To keep it, you don't need to do anything. " + CANCEL[store].format(site=settings.PROJECT_NAME)
    (item,) = InboxItem.objects.filter(kind__name="trial_ending")
    assert rendered(text_of(item.kind.name).message, item.payload["data"], item.variant) == f"{happens} {to_do}"
    (sent,) = mail.outbox
    assert (sent.to, sent.subject) == ([alice.email], "Your free trial is about to end")
    assert happens in sent.body and to_do in sent.body
    page = sent.alternatives[0][0]
    assert happens in page and to_do.replace("&", "&amp;").replace("'", "&#x27;") in page


@pytest.mark.django_db
@pytest.mark.parametrize("change", [{"in_trial": False}, {"renews": False}, {"reference": "another"}])
def test_a_reminder_still_waiting_when_the_trial_turns_or_is_cancelled_reaches_nobody(alice, change):
    _trial(alice)
    trials.remind()
    Subscription.objects.update(**change)

    deliver_waiting_notices()

    assert not InboxItem.objects.exists() and mail.outbox == []


@pytest.mark.django_db
def test_a_reminder_still_waiting_when_the_trial_ends_reaches_nobody(alice, clock):
    _trial(alice)
    trials.remind()
    clock(NOW + timedelta(hours=20))

    deliver_waiting_notices()

    assert not InboxItem.objects.exists() and mail.outbox == []


@pytest.mark.django_db
def test_it_reaches_the_person_on_trial_and_nobody_else_on_one(alice):
    _trial(alice)
    trials.remind()
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    _trial(bob, reference="subscription-2", ends_in=timedelta(days=5))

    deliver_waiting_notices()

    assert [item.user for item in InboxItem.objects.all()] == [alice]


@pytest.mark.django_db
def test_nobody_is_reminded_while_billing_is_off(alice, billing_off):
    _trial(alice)

    assert trials.remind() == 0


@pytest.mark.parametrize("enabled", [True, False])
def test_the_reminder_runs_hourly_and_only_while_billing_is_on(monkeypatch, settings, enabled):
    settings.BILLING_ENABLED = enabled
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

    task = declared_tasks().get("remind_of_trials_ending")
    if not enabled:
        assert task is None
        return
    assert (task.task, task.crontab, task.staff_may, task.on_restart, str(task.title), str(task.description)) == (
        "remind_of_trials_ending",
        "0 * * * *",
        StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW,
        Source.DATABASE,
        "Remind people their free trial is ending",
        "Tells everybody whose free trial becomes a paid subscription within a day, once.",
    )


def test_the_kind_is_named_for_the_settings_page_and_its_push_goes_stale_before_the_trial_ends():
    text, push = text_of("trial_ending"), get_kind("trial_ending").push
    assert (str(text.label), str(text.description)) == (
        "Your free trial ending",
        "The day before your free trial becomes a paid subscription.",
    )
    assert (push.badge, push.ttl) == (True, timedelta(hours=6))
    assert get_kind("subscription_changed").push.badge is True


def test_a_moment_is_written_in_the_sites_time_and_says_which():
    assert moment("2031-01-02T01:30:00+03:00") == "Jan. 1, 2031, 10:30 p.m. UTC"
