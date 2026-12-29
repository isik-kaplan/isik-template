"""Store events as staff see them: whatever a store sent is readable, without secrets, and only a failure is retried."""

from datetime import timedelta

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.db import transaction
from django.test import Client
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.inbound.choices import EventState

from apps.billing.event_types import label_of
from apps.billing.models import InboundEvent, Subscription
from apps.billing.outcomes import OUTCOME_OF
from apps.billing.redaction import SECRET_WORDS, without_secrets
from apps.billing.revenuecat import RevenueCatEventType
from apps.billing.stores import fill_stores
from apps.common.links import api_path
from apps.users.models.user import User


SECRET = "the-secret-itself"
SEE, RETRY = "billing:view:store_event", "billing:retry:store_event"
PLAIN = st.none() | st.booleans() | st.integers() | st.text(max_size=8)
NAMES = st.from_regex(r"[a-m_]{1,8}", fullmatch=True)
SECRET_NAMES = st.builds("{}{}".format, st.sampled_from(["", "my_"]), st.sampled_from(SECRET_WORDS)) | st.just(
    "subscriber_attributes"
)
JSON = st.recursive(PLAIN, lambda inner: st.lists(inner, max_size=3) | st.dictionaries(NAMES, inner, max_size=3))


@given(payload=JSON)
def test_a_payload_naming_no_secret_is_shown_unchanged(payload):
    assert without_secrets(payload) == payload


@given(payload=JSON, name=SECRET_NAMES, upper=st.booleans(), wrapped=st.booleans())
@example(payload=None, name="subscriber_attributes", upper=False, wrapped=True)
@example(payload=None, name="subscriber_attributes", upper=False, wrapped=False)
def test_a_secret_is_never_shown_however_deep_and_its_name_always_is(payload, name, upper, wrapped):
    name = name.upper() if upper and name != "subscriber_attributes" else name
    secret = {"inner": SECRET} if wrapped else SECRET

    shown = without_secrets({"event": [{name: secret, "beside": payload}]})

    assert SECRET not in str(shown)
    assert name in shown["event"][0]
    assert shown["event"][0]["beside"] == payload


@given(sent=st.sampled_from(RevenueCatEventType.values) | st.text(max_size=20))
def test_a_known_type_reads_by_its_name_and_any_other_as_it_was_sent(sent):
    known = sent in RevenueCatEventType.values

    assert label_of(sent) == (RevenueCatEventType(sent).label if known else sent)


# Each side of every gate, pinned: who may see, who may retry, a failure or not, and billing off.
@pytest.mark.django_db
@given(
    state=st.sampled_from(EventState),
    held=st.sampled_from([None, SEE, RETRY]),
    enabled=st.booleans(),
    named=st.sampled_from(["them", "nobody", "nonsense"]),
)
@example(state=EventState.ABANDONED, held=RETRY, enabled=True, named="them")
@example(state=EventState.PROCESSED, held=RETRY, enabled=True, named="nobody")
@example(state=EventState.ABANDONED, held=SEE, enabled=True, named="nonsense")
@example(state=EventState.ABANDONED, held=None, enabled=True, named="them")
@example(state=EventState.ABANDONED, held=RETRY, enabled=False, named="them")
def test_events_are_read_and_retried_by_who_may_and_only_a_failure_once(settings, audited, state, held, enabled, named):
    settings.BILLING_ENABLED = enabled
    audited.clear()
    client = Client()
    with transaction.atomic():
        person = User.objects.create_user(username="staffer", email="staffer@example.test", is_staff=True)
        if held:
            person.user_permissions.add(PermissionRow.objects.get(codename=held))
        client.force_login(person)
        told = {"them": {"app_user_id": str(person.pk)}, "nobody": {}, "nonsense": {"app_user_id": 7, "aliases": 7}}
        event = InboundEvent.objects.create(source="revenuecat", state=state, payload={"event": told[named]})
        detail, retry = (api_path(f"billing:store-events-{name}", event.pk) for name in ("detail", "retry"))

        listed, read = client.get(api_path("billing:store-events-list"), {"person": person.pk}), client.get(detail)
        types = client.get(api_path("billing:store-events-types"))
        first, second = client.post(retry), client.post(retry)

        readable = 404 if not enabled else 200 if held else 403
        assert (listed.status_code, read.status_code, types.status_code) == (readable, readable, readable)
        if readable == 200:
            assert [row["name"] for row in types.json()] == RevenueCatEventType.values
            assert [row["id"] for row in listed.json()["results"]] == ([str(event.pk)] if named == "them" else [])
            assert read.json()["outcome"] == OUTCOME_OF[state]
            assert read.json()["person"] == (str(person.pk) if named == "them" else None)
            assert read.json()["person_label"] == ("staffer" if named == "them" else None)
        failed = state == EventState.ABANDONED
        allowed = enabled and held == RETRY
        refused = 404 if not enabled else 403
        assert first.status_code == ((200 if failed else 400) if allowed else refused)
        assert second.status_code == (400 if allowed else refused)
        assert [line["store_event"] for line in audited] == ([str(event.pk)] if allowed and failed else [])
        event.refresh_from_db()
        assert event.state == (EventState.PENDING if allowed and failed else state)
        assert client.post(api_path("billing:store-events-list")).status_code == (405 if readable == 200 else refused)
        transaction.set_rollback(True)


@pytest.mark.django_db
@given(
    known=st.sampled_from(["", "PLAY_STORE"]),
    named=st.lists(st.sampled_from([None, "APP_STORE", "STRIPE"]), max_size=4),
)
@example(known="", named=["STRIPE", "APP_STORE", None])
def test_an_old_subscription_gets_the_last_store_its_events_named_and_a_known_one_keeps_its_own(known, named):
    with transaction.atomic():
        holder = User.objects.create_user(email="old@example.test")
        Subscription.objects.create(
            holder=holder,
            reference="subscription-1",
            store=known,
            renews=True,
            in_trial=False,
            billing_issue=False,
            last_event_at=timezone.now(),
        )
        for number, store in enumerate(named):
            event = {"original_transaction_id": "subscription-1", "store": store}
            at = timezone.now() + timedelta(minutes=number)
            InboundEvent.objects.create(source="revenuecat", payload={"event": event}, received_at=at)

        fill_stores()
        fill_stores()

        last = next((store for store in reversed(named) if store), "")
        assert Subscription.objects.get().store == (known or last)
        transaction.set_rollback(True)
