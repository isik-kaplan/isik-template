"""Subscriptions from before their store was kept get it from the events that told of them."""

from datetime import timedelta

import pytest
from django.apps import apps
from django.db.models.signals import post_migrate
from django.utils import timezone

from apps.billing.models import InboundEvent, Subscription
from apps.billing.stores import fill_stores


def _subscription(holder, reference, store=""):
    return Subscription.objects.create(
        holder=holder,
        reference=reference,
        product="pro",
        store=store,
        renews=True,
        in_trial=False,
        billing_issue=False,
        last_event_at=timezone.now(),
    )


def _told(store, reference, *, ago):
    event = {"original_transaction_id": reference, "store": store}
    InboundEvent.objects.create(
        source="revenuecat", payload={"event": event}, received_at=timezone.now() - timedelta(days=ago)
    )


@pytest.mark.django_db
def test_only_an_unknown_store_is_filled_in_with_the_latest_its_events_name(alice):
    for reference, store in [("old", ""), ("known", "PLAY_STORE"), ("silent", ""), ("", "")]:
        _subscription(alice, reference, store)
    _told("PLAY_STORE", "old", ago=3)
    _told("APP_STORE", "old", ago=2)
    _told(None, "old", ago=1)
    _told("APP_STORE", "known", ago=1)
    _told("APP_STORE", "", ago=1)

    fill_stores()

    assert dict(Subscription.objects.values_list("reference", "store")) == {
        "old": "APP_STORE",
        "known": "PLAY_STORE",
        "silent": "",
        "": "",
    }


def test_every_migrate_does_it():
    billing = apps.get_app_config("billing")

    assert fill_stores in post_migrate._live_receivers(billing)[0]
    assert fill_stores not in post_migrate._live_receivers(apps.get_app_config("auth"))[0]
    assert post_migrate.disconnect(sender=billing, dispatch_uid="billing_fill_stores")
    post_migrate.connect(fill_stores, sender=billing, dispatch_uid="billing_fill_stores")
