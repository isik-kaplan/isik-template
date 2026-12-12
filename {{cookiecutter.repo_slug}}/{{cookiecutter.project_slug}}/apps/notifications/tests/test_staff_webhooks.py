"""The admin's view of every webhook endpoint and what each was sent: who reads it, who retries and unparks."""

from datetime import datetime, timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
{%- if cookiecutter.webhooks == "staff" %}
from isik.django.apps.permissions.rows import rows_named
{%- endif %}

from apps.common.links import api_path
from apps.notifications.models import Delivery, DeliveryAttempt, Endpoint, Notice, NoticeKindPolicy, WebhookDelivery
from apps.users.models.user import User
{%- if cookiecutter.webhooks == "staff" %}
from apps.users.permissions import Permission
{%- endif %}


ENDPOINTS = api_path("notifications:staff-webhook-endpoints-list")
DELIVERIES = api_path("notifications:staff-webhook-deliveries-list")


def _endpoint(url, **fields):
{%- if cookiecutter.webhooks == "users" %}
    if "owner" not in fields:
        bob = User.objects.filter(username="bob").first()
        fields["owner"] = bob or User.objects.create_user(username="bob", email="bob@example.test")
{%- endif %}
    return Endpoint.objects.create(url=url, secret="s3cret", **fields)


def _delivery(endpoint, state="abandoned", ago=0):
    notice = Notice.objects.create(kind=NoticeKindPolicy.objects.get(name="signed_out_by_policy"))
    delivery = Delivery.objects.create(
        notice=notice,
        channel="webhook",
        target_key=f"endpoint:{endpoint.pk}",
        state=state,
        created_at=timezone.now() - timedelta(minutes=ago),
    )
    WebhookDelivery.objects.create(delivery=delivery, endpoint_id=str(endpoint.pk))
    DeliveryAttempt.objects.create(
        delivery=delivery,
        attempt_no=1,
        status_code=500,
        succeeded=False,
        started_at=timezone.now(),
        duration_ms=12,
        triggered_by="send",
    )
    return delivery


@pytest.fixture
def looking(signed_in):
    """Staff alone: they read every endpoint and change none."""
    User.objects.filter(pk=signed_in.pk).update(is_staff=True)
    return signed_in


@pytest.fixture
def tending(signed_in):
{%- if cookiecutter.webhooks == "users" %}
    """A superuser: somebody else's endpoint is theirs to unpark, and its deliveries theirs to retry."""
    User.objects.filter(pk=signed_in.pk).update(is_staff=True, is_superuser=True)
{%- else %}
    """Whoever manages the deployment's endpoints, who unparks them and retries what they were sent."""
    signed_in.user_permissions.add(*rows_named([str(Permission.NOTIFICATIONS_MANAGE_WEBHOOK_ENDPOINT)]))
{%- endif %}
    return signed_in


def _urls(response):
    return [row["url"] for row in response.json()["results"]]


@pytest.mark.django_db
def test_staff_see_every_endpoint_with_its_standing_and_last_delivery(client, looking):
    active = _endpoint("https://active.example.test/")
    _endpoint("https://parked.example.test/", parked_at=timezone.now(), consecutive_failures=5)
    _endpoint("https://paused.example.test/", is_active=False)
    _delivery(active, ago=5)
    latest = _delivery(active, state="sent")

    rows = {row["url"]: row for row in client.get(ENDPOINTS).json()["results"]}

    assert {url: row["standing"] for url, row in rows.items()} == {
        "https://active.example.test/": "active",
        "https://parked.example.test/": "parked",
        "https://paused.example.test/": "paused",
    }
    assert datetime.fromisoformat(rows["https://active.example.test/"]["last_delivery_at"]) == latest.created_at
    assert rows["https://parked.example.test/"]["last_delivery_at"] is None
    assert "secret" not in rows["https://active.example.test/"]
{%- if cookiecutter.webhooks == "users" %}
    assert rows["https://active.example.test/"]["owner_email"] == "bob@example.test"
{%- endif %}


@pytest.mark.django_db
def test_endpoints_are_filtered_by_standing_searched_by_url_and_sorted_by_last_delivery(client, looking):
    old = _endpoint("https://old.example.test/")
    new = _endpoint("https://new.example.test/")
    _endpoint("https://parked.example.test/", parked_at=timezone.now())
    _delivery(old, ago=60)
    _delivery(new)

    assert _urls(client.get(ENDPOINTS, {"standing": "parked"})) == ["https://parked.example.test/"]
    assert _urls(client.get(ENDPOINTS, {"search": "old"})) == ["https://old.example.test/"]
    assert _urls(client.get(ENDPOINTS, {"standing": "active", "ordering": "-last_delivery_at"})) == [
        "https://new.example.test/",
        "https://old.example.test/",
    ]
{%- if cookiecutter.webhooks == "users" %}


@pytest.mark.django_db
def test_endpoints_are_filtered_by_whose_they_are(client, looking):
    _endpoint("https://bob.example.test/")
    _endpoint("https://alice.example.test/", owner=looking)

    assert _urls(client.get(ENDPOINTS, {"owner": str(looking.pk)})) == ["https://alice.example.test/"]
    assert _urls(client.get(ENDPOINTS, {"search": "bob@"})) == ["https://bob.example.test/"]
{%- endif %}


@pytest.mark.django_db
@pytest.mark.parametrize("path", [ENDPOINTS, DELIVERIES])
def test_somebody_who_is_not_staff_reads_neither(client, signed_in, path):
    assert client.get(path).status_code == 403


@pytest.mark.django_db
@pytest.mark.parametrize("path", [ENDPOINTS, DELIVERIES])
def test_switched_off_there_is_nothing_to_read(client, tending, webhooks_off, path):
    assert client.get(path).status_code == 404


@pytest.mark.django_db
@pytest.mark.parametrize("path", [ENDPOINTS, DELIVERIES])
def test_nothing_is_registered_here(client, tending, path):
    response = client.post(path, {"url": "https://x.example.test/"}, content_type="application/json")

    assert (response.status_code, response.json()) == (
        405,
        {"detail": 'Method "POST" not allowed.', "code": "method_not_allowed"},
    )


@pytest.mark.django_db
@pytest.mark.parametrize("path", [ENDPOINTS, DELIVERIES])
def test_a_list_answers_in_the_format_its_suffix_names_and_in_no_other(client, looking, path):
    assert client.get(path.rstrip("/") + ".json").status_code == 200
    assert client.get(path.rstrip("/") + ".xml").status_code == 404


def _queries(client, path):
    # The first request also reads what the rest find cached.
    client.get(path)
    with CaptureQueriesContext(connection) as captured:
        client.get(path)
    return len(captured)


@pytest.mark.django_db
def test_listing_endpoints_asks_the_same_whatever_their_number(client, looking):
    """Each endpoint's kinds come with the page (isik's prefetch), not one query per endpoint."""
    _endpoint("https://first.example.test/")
    once = _queries(client, ENDPOINTS)
    _endpoint("https://second.example.test/")
    _endpoint("https://third.example.test/")

    assert _queries(client, ENDPOINTS) == once


@pytest.mark.django_db
def test_listing_deliveries_asks_the_same_whatever_their_number(client, looking):
    """Each row's kind, endpoint and attempts come with the page, not one query per row."""
    _delivery(_endpoint("https://first.example.test/"))
    once = _queries(client, DELIVERIES)
    _delivery(_endpoint("https://second.example.test/"))
    _delivery(_endpoint("https://third.example.test/"))

    assert _queries(client, DELIVERIES) == once


@pytest.mark.django_db
def test_whoever_tends_them_unparks_one(client, tending):
    endpoint = _endpoint("https://parked.example.test/", parked_at=timezone.now(), consecutive_failures=5)

    response = client.post(api_path("notifications:staff-webhook-endpoints-unpark", endpoint.pk))

    assert response.status_code == 200, response.content
    assert (response.json()["standing"], response.json()["consecutive_failures"]) == ("active", 0)
    endpoint.refresh_from_db()
    assert endpoint.parked_at is None


@pytest.mark.django_db
def test_staff_alone_unpark_nothing(client, looking):
    endpoint = _endpoint("https://parked.example.test/", parked_at=timezone.now())

    assert client.post(api_path("notifications:staff-webhook-endpoints-unpark", endpoint.pk)).status_code == 403
    endpoint.refresh_from_db()
    assert endpoint.parked_at is not None


@pytest.mark.django_db
def test_staff_see_an_endpoints_deliveries_newest_first_with_their_attempts(client, looking):
    endpoint = _endpoint("https://hooks.example.test/")
    older = _delivery(endpoint, ago=5)
    newer = _delivery(endpoint, state="sent")
    _delivery(_endpoint("https://other.example.test/"))

    rows = client.get(DELIVERIES, {"endpoint": str(endpoint.pk)}).json()["results"]

    assert [row["id"] for row in rows] == [str(newer.pk), str(older.pk)]
    assert rows[0]["endpoint"] == str(endpoint.pk)
    assert rows[0]["kind"] == "signed_out_by_policy"
    assert [attempt["status_code"] for attempt in rows[0]["attempts"]] == [500]
    given_up = [row["id"] for row in client.get(DELIVERIES, {"state": "abandoned"}).json()["results"]]
    assert str(older.pk) in given_up
    assert str(newer.pk) not in given_up


@pytest.mark.django_db
def test_whoever_tends_them_retries_an_abandoned_delivery(client, tending):
    delivery = _delivery(_endpoint("https://hooks.example.test/"))

    response = client.post(api_path("notifications:staff-webhook-deliveries-retry", delivery.pk))

    assert response.status_code == 200, response.content
    assert response.json()["state"] == "pending"


@pytest.mark.django_db
def test_a_retry_to_a_parked_endpoint_is_refused_saying_why(client, tending):
    delivery = _delivery(_endpoint("https://parked.example.test/", parked_at=timezone.now()))

    response = client.post(api_path("notifications:staff-webhook-deliveries-retry", delivery.pk))

    assert (response.status_code, response.json()["detail"]) == (400, "The endpoint is parked - unpark it first.")
    delivery.refresh_from_db()
    assert delivery.state == "abandoned"


@pytest.mark.django_db
def test_staff_alone_retry_nothing(client, looking):
    delivery = _delivery(_endpoint("https://hooks.example.test/"))

    assert client.post(api_path("notifications:staff-webhook-deliveries-retry", delivery.pk)).status_code == 403
