"""A delivery staff retry goes out again only when it was given up on and its endpoint can still take it."""

import pytest
from django.db import transaction
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import api_path
from apps.notifications.models import Delivery, Endpoint, Notice, NoticeKindPolicy, WebhookDelivery
from apps.users.models.user import User


pytestmark = pytest.mark.django_db


@pytest.fixture
def tending(client, db):
    person = User.objects.create_user(email="tender@example.test", username="tender", is_staff=True, is_superuser=True)
    client.force_login(person)
    return client


# The one draw a retry goes through, pinned.
@example(state="abandoned", standing="active")
@example(state="abandoned", standing="parked")
@given(
    state=st.sampled_from(["pending", "sent", "abandoned"]), standing=st.sampled_from(["active", "parked", "paused"])
)
def test_a_retry_goes_out_only_for_an_abandoned_delivery_to_an_active_endpoint(tending, state, standing):
    with transaction.atomic():
        endpoint = Endpoint.objects.create(
            url="https://hooks.example.test/",
            secret="s3cret",
            is_active=standing != "paused",
            parked_at=timezone.now() if standing == "parked" else None,
{%- if cookiecutter.webhooks == "users" %}
            owner=User.objects.create_user(email="bob@example.test", username="bob"),
{%- endif %}
        )
        notice = Notice.objects.create(kind=NoticeKindPolicy.objects.get(name="signed_out_by_policy"))
        delivery = Delivery.objects.create(
            notice=notice, channel="webhook", target_key=f"endpoint:{endpoint.pk}", state=state
        )
        WebhookDelivery.objects.create(delivery=delivery, endpoint_id=str(endpoint.pk))

        response = tending.post(api_path("notifications:staff-webhook-deliveries-retry", delivery.pk))

        retried = state == "abandoned" and standing == "active"
        assert response.status_code == (200 if retried else 400)
        if retried:
            assert response.json()["id"] == str(delivery.pk)
        else:
            delivery.refresh_from_db()
            assert delivery.state == state
        transaction.set_rollback(True)
