"""What the stores sent, as staff see it: who may read it, what's left out, and retrying one that failed."""

from datetime import UTC, datetime, timedelta

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.db import connection
from django.test.utils import CaptureQueriesContext
from isik.django.apps.inbound.choices import EventState

from apps.billing.models import InboundEvent
from apps.common.links import api_path
from apps.users.models.user import User
from apps.users.permissions import Permission


EVENTS = api_path("billing:store-events-list")
TYPES = api_path("billing:store-events-types")
RECEIVED = datetime(2031, 1, 1, 12, tzinfo=UTC)
SEE = "You cannot see what the stores sent."
RETRY = "You cannot retry a store event."
NOT_FAILED = {"detail": "Only an event that failed is retried, and this one hasn't.", "code": "not_failed"}


def _detail(event):
    return api_path("billing:store-events-detail", event.pk)


def _retry(event):
    return api_path("billing:store-events-retry", event.pk)


def _event(event_id="event-1", *, state=EventState.PROCESSED, kind="RENEWAL", ago=0, **fields):
    told = fields.pop("told", {})
    return InboundEvent.objects.create(
        source="revenuecat",
        event_id=event_id,
        event_type=kind,
        state=state,
        received_at=RECEIVED - timedelta(minutes=ago),
        next_attempt_at=RECEIVED,
        payload={"event": {"id": event_id, "type": kind, **told}},
        **fields,
    )


def _may(user, permission):
    user.user_permissions.add(PermissionRow.objects.get(codename=permission))


@pytest.fixture
def looking(signed_in):
    """Holds the permission to see them, and not to retry one."""
    _may(signed_in, Permission.BILLING_VIEW_STORE_EVENT)
    return signed_in


@pytest.fixture
def retrying(signed_in):
    """Holds the permission to retry, which brings the one to see."""
    _may(signed_in, Permission.BILLING_RETRY_STORE_EVENT)
    return signed_in


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test", first_name="Bob", last_name="Stone")


def _ids(response):
    return [row["event_type"] for row in response.json()["results"]]


@pytest.mark.django_db
def test_they_are_listed_newest_first_with_whom_each_is_about_and_what_became_of_it(client, looking, bob):
    older = _event("event-1", ago=5, state=EventState.ABANDONED, last_error="No such product.")
    newer = _event("event-2", kind="CANCELLATION", told={"app_user_id": str(bob.pk)})

    assert client.get(EVENTS).json()["results"] == [
        {
            "id": str(newer.pk),
            "source": "revenuecat",
            "event_type": "CANCELLATION",
            "event_type_label": "Cancellation",
            "outcome": "handled",
            "person": str(bob.pk),
            "person_label": "Bob Stone",
            "received_at": "2031-01-01T12:00:00Z",
        },
        {
            "id": str(older.pk),
            "source": "revenuecat",
            "event_type": "RENEWAL",
            "event_type_label": "Renewal",
            "outcome": "failed",
            "person": None,
            "person_label": None,
            "received_at": "2031-01-01T11:55:00Z",
        },
    ]
    assert _ids(client.get(EVENTS, {"ordering": "received_at"})) == ["RENEWAL", "CANCELLATION"]


@pytest.mark.django_db
def test_one_in_full_says_how_handling_it_went_and_leaves_the_payloads_secrets_out(client, looking, bob):
    event = _event(
        state=EventState.PENDING,
        attempt_count=2,
        last_error="No such product.",
        told={
            "app_user_id": str(bob.pk),
            "price": 9.99,
            "purchase_token": "abc",
            "subscriber_attributes": {"$email": {"value": "bob@example.test"}},
        },
    )

    assert client.get(_detail(event)).json() == {
        "id": str(event.pk),
        "source": "revenuecat",
        "event_type": "RENEWAL",
        "event_type_label": "Renewal",
        "outcome": "waiting",
        "person": str(bob.pk),
        "person_label": "Bob Stone",
        "received_at": "2031-01-01T12:00:00Z",
        "event_id": "event-1",
        "attempt_count": 2,
        "next_attempt_at": "2031-01-01T12:00:00Z",
        "processed_at": None,
        "last_error": "No such product.",
        "payload": {
            "event": {
                "id": "event-1",
                "type": "RENEWAL",
                "app_user_id": str(bob.pk),
                "price": 9.99,
                "purchase_token": "[redacted]",
                "subscriber_attributes": {"$email": "[redacted]"},
            }
        },
    }


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("asked", "found"),
    [
        ({"outcome": "handled"}, ["IGNORED", "PROCESSED"]),
        ({"outcome": "waiting"}, ["PENDING", "PROCESSING"]),
        ({"outcome": "failed"}, ["ABANDONED"]),
        ({"event_type": "PENDING"}, ["PENDING"]),
        ({"search": "sent-processing"}, ["PROCESSING"]),
        ({"search": "abandon"}, ["ABANDONED"]),
        ({"search": "bought-ignored"}, ["IGNORED"]),
        ({"search": "revenuecat"}, ["ABANDONED", "IGNORED", "PENDING", "PROCESSED", "PROCESSING"]),
        ({"search": "nothing"}, []),
    ],
)
def test_they_are_filtered_and_searched(client, looking, asked, found):
    for state in EventState:
        _event(f"sent-{state}", state=state, kind=state.upper(), told={"original_transaction_id": f"bought-{state}"})

    assert sorted(_ids(client.get(EVENTS, asked))) == found


@pytest.mark.django_db
def test_the_types_a_store_may_send_are_listed_with_how_staff_read_them(client, looking):
    assert client.get(TYPES).json() == [
        {"name": "INITIAL_PURCHASE", "label": "Initial purchase"},
        {"name": "RENEWAL", "label": "Renewal"},
        {"name": "CANCELLATION", "label": "Cancellation"},
        {"name": "UNCANCELLATION", "label": "Cancellation undone"},
        {"name": "NON_RENEWING_PURCHASE", "label": "One-time purchase"},
        {"name": "SUBSCRIPTION_PAUSED", "label": "Subscription paused"},
        {"name": "SUBSCRIPTION_EXTENDED", "label": "Subscription extended"},
        {"name": "EXPIRATION", "label": "Expiration"},
        {"name": "BILLING_ISSUE", "label": "Billing issue"},
        {"name": "PRODUCT_CHANGE", "label": "Product change"},
        {"name": "TRANSFER", "label": "Transfer to another account"},
        {"name": "TEST", "label": "Test"},
    ]


@pytest.mark.django_db
@pytest.mark.parametrize("kind", ["VIRTUAL_CURRENCY_TRANSACTION", ""])
def test_a_type_the_store_has_added_since_reads_as_it_was_sent(client, looking, kind):
    event = _event(kind=kind)

    assert client.get(_detail(event)).json()["event_type_label"] == kind


@pytest.mark.django_db
def test_an_outcome_there_is_none_of_is_refused(client, looking):
    assert client.get(EVENTS, {"outcome": "lost"}).status_code == 400


@pytest.mark.django_db
def test_they_are_filtered_by_whom_they_name_wherever_they_name_them(client, looking, bob):
    bobs = str(bob.pk)
    _event("1", kind="A", told={"app_user_id": bobs})
    _event("2", kind="B", told={"original_app_user_id": bobs})
    _event("3", kind="C", told={"aliases": ["$RCAnonymousID:1", bobs]})
    _event("4", kind="D", told={"transferred_to": [bobs]})
    _event("5", kind="E", told={"transferred_from": [bobs]})
    _event("6", kind="F", told={"app_user_id": str(looking.pk)})
    _event("7", kind="G")

    assert sorted(_ids(client.get(EVENTS, {"person": bobs}))) == ["A", "B", "C", "D", "E"]


@pytest.mark.django_db
def test_listing_them_asks_the_same_whatever_their_number(client, looking, bob):
    def queries():
        client.get(EVENTS)
        with CaptureQueriesContext(connection) as captured:
            client.get(EVENTS)
        return len(captured)

    _event("1", told={"app_user_id": str(bob.pk)})
    once = queries()
    _event("2", told={"app_user_id": str(looking.pk)})
    _event("3", told={"app_user_id": str(bob.pk)})

    assert queries() == once


@pytest.mark.django_db
@pytest.mark.parametrize("staff", [True, False])
def test_nobody_without_the_permission_reads_or_retries_any_staff_included(client, signed_in, staff):
    User.objects.filter(pk=signed_in.pk).update(is_staff=staff)
    event = _event(state=EventState.ABANDONED)

    for response in (client.get(EVENTS), client.get(TYPES), client.get(_detail(event)), client.post(_retry(event))):
        assert (response.status_code, response.json()["detail"]) == (403, SEE)
    event.refresh_from_db()
    assert event.state == EventState.ABANDONED


@pytest.mark.django_db
def test_seeing_them_is_not_retrying_them(client, looking, audited):
    event = _event(state=EventState.ABANDONED)

    response = client.post(_retry(event))

    assert (response.status_code, response.json()["detail"]) == (403, RETRY)
    event.refresh_from_db()
    assert event.state == EventState.ABANDONED
    assert audited == []


@pytest.fixture
def asked(monkeypatch):
    """The events isik was asked to handle, none of them handled."""
    from isik.django.apps.inbound import tasks

    sent = []
    monkeypatch.setattr(tasks.process, "delay", lambda partition, event_id: sent.append((partition, event_id)))
    return sent


@pytest.mark.django_db
def test_a_failed_one_retried_waits_again_with_its_attempts_from_none_and_is_audited(
    client, retrying, audited, asked, django_capture_on_commit_callbacks
):
    event = _event(state=EventState.ABANDONED, attempt_count=9, last_error="No such product.", processed_at=RECEIVED)

    with django_capture_on_commit_callbacks(execute=True):
        response = client.post(_retry(event))

    assert response.status_code == 200, response.content
    answer = response.json()
    assert (answer["id"], answer["outcome"], answer["attempt_count"]) == (str(event.pk), "waiting", 0)
    assert (answer["processed_at"], answer["last_error"]) == (None, "No such product.")
    assert answer["payload"] == {"event": {"id": "event-1", "type": "RENEWAL"}}
    assert asked == [(None, str(event.pk))]
    assert [(line["event"], line["store_event"], line["staff"]) for line in audited] == [
        ("store_event.retried", str(event.pk), str(retrying.pk))
    ]


@pytest.mark.django_db
def test_pressed_twice_it_is_retried_once(client, retrying, audited, asked, django_capture_on_commit_callbacks):
    event = _event(state=EventState.ABANDONED)

    with django_capture_on_commit_callbacks(execute=True):
        first, second = client.post(_retry(event)), client.post(_retry(event))

    assert (first.status_code, second.status_code) == (200, 400)
    assert second.json() == NOT_FAILED
    assert len(asked) == len(audited) == 1


@pytest.mark.django_db
@pytest.mark.parametrize("state", [state for state in EventState if state != EventState.ABANDONED])
def test_one_that_has_not_failed_is_not_retried(client, retrying, audited, state):
    event = _event(state=state)

    response = client.post(_retry(event))

    assert (response.status_code, response.json()) == (400, NOT_FAILED)
    event.refresh_from_db()
    assert event.state == state
    assert audited == []


@pytest.mark.django_db
def test_none_is_made_here(client, retrying):
    response = client.post(EVENTS, {}, content_type="application/json")

    assert (response.status_code, response.json()) == (
        405,
        {"detail": 'Method "POST" not allowed.', "code": "method_not_allowed"},
    )


@pytest.mark.django_db
def test_switched_off_there_are_none_to_read_or_retry(client, retrying, billing_off):
    event = _event(state=EventState.ABANDONED)

    for response in (client.get(EVENTS), client.get(TYPES), client.get(_detail(event)), client.post(_retry(event))):
        assert response.status_code == 404
    event.refresh_from_db()
    assert event.state == EventState.ABANDONED
