"""A store purchase told by RevenueCat's webhook, through isik's receiver, into the subscription the person sees."""

import json
from datetime import UTC, datetime, timedelta

import pytest
from django.core import mail
from django.utils import timezone
from isik.django.apps.accounts.deletion import delete_account

from apps.billing.models import Subscription
from apps.common.links import api_path
from apps.users.models.user import User


WEBHOOK = api_path("billing:inbound")
SUBSCRIPTIONS = api_path("billing:subscriptions-list")
DELETION = api_path("users:account-deletion")
SECRET = "a-shared-secret"


@pytest.fixture(autouse=True)
def _revenuecat(settings):
    billing = {**settings.ISIK["DJANGO"]["BILLING"], "OPTIONS": {"SECRETS": [SECRET]}, "PERIODS": {"pro": "monthly"}}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "BILLING": billing}}


def _milliseconds(moment):
    return int(moment.timestamp() * 1000)


def _told(client, holder, *, event_id="event-1", kind="INITIAL_PURCHASE", secret=SECRET, expires=None):
    expires = expires or timezone.now() + timedelta(days=30)
    event = {
        "id": event_id,
        "type": kind,
        "app_user_id": str(holder.pk),
        "original_app_user_id": str(holder.pk),
        "aliases": [str(holder.pk)],
        "original_transaction_id": "transaction-1",
        "product_id": "pro",
        "store": "APP_STORE",
        "entitlement_ids": [],
        "period_type": "NORMAL",
        "purchased_at_ms": _milliseconds(timezone.now()),
        "expiration_at_ms": _milliseconds(expires),
        "event_timestamp_ms": _milliseconds(timezone.now()),
    }
    return client.post(
        WEBHOOK, json.dumps({"event": event}), content_type="application/json", HTTP_AUTHORIZATION=secret
    )


@pytest.mark.django_db
def test_a_purchase_told_by_the_store_is_the_subscription_the_person_sees(client, signed_in):
    expires = datetime(2031, 1, 1, tzinfo=UTC)

    assert _told(client, signed_in, expires=expires).status_code == 200

    assert client.get(SUBSCRIPTIONS).json()["results"] == [
        {
            "id": str(Subscription.objects.get().pk),
            "product": "pro",
            "period": "monthly",
            "store": "APP_STORE",
            "renews": True,
            "in_trial": False,
            "billing_issue": False,
            "expires_at": "2031-01-01T00:00:00Z",
        }
    ]
    assert client.get(DELETION).json()["store_subscription_renews"] is True


@pytest.mark.django_db
def test_a_cancelled_subscription_no_longer_warns_that_deleting_leaves_it_charging(client, signed_in):
    _told(client, signed_in)
    _told(client, signed_in, event_id="event-2", kind="CANCELLATION")

    assert client.get(DELETION).json()["store_subscription_renews"] is False


@pytest.mark.django_db
def test_a_webhook_without_a_secret_it_was_given_is_refused_and_changes_nothing(client, signed_in):
    assert _told(client, signed_in, secret="a-guess").status_code == 401
    assert not Subscription.objects.exists()


@pytest.mark.django_db
def test_a_person_sees_only_their_own_subscriptions(client, signed_in):
    _told(client, User.objects.create_user(username="bob", email="bob@example.test"))

    assert client.get(SUBSCRIPTIONS).json()["results"] == []


@pytest.mark.django_db
def test_nobody_signed_in_is_shown_any(client):
    assert client.get(SUBSCRIPTIONS).status_code == 403


@pytest.mark.django_db
def test_switched_off_neither_the_webhook_nor_the_subscriptions_are_there(client, signed_in, billing_off):
    assert _told(client, signed_in).status_code == 404
    assert client.get(SUBSCRIPTIONS).status_code == 404
    assert not Subscription.objects.exists()


@pytest.mark.django_db
@pytest.mark.parametrize("renews", [True, False])
def test_the_mail_saying_the_account_is_deleted_warns_only_of_a_subscription_that_renews(client, signed_in, renews):
    _told(client, signed_in)
    if not renews:
        _told(client, signed_in, event_id="event-2", kind="CANCELLATION")

    delete_account(signed_in)

    (sent,) = mail.outbox
    warning = (
        "Your subscription was still renewing, and deleting your account doesn't cancel it. "
        "The App Store or Google Play keeps charging you until you cancel it there."
    )
    assert (warning in sent.body, warning in sent.alternatives[0][0]) == (renews, renews)
