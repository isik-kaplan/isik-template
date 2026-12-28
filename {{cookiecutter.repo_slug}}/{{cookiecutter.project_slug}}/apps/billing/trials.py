"""Telling people that their free trial is about to turn into a paid plan."""

from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from isik.django.apps.notifications.kinds import raise_notice

from apps.billing.models import InboundEvent, Subscription
from apps.billing.store_backend import store_backend
from apps.notifications.kinds import TRIAL_ENDING
from apps.notifications.models import Notice


# How long before a trial's end its reminder goes out.
TRIAL_NOTICE = timedelta(days=1)


def turning():
    """The trials that renew into a paid plan within TRIAL_NOTICE. None once they have turned, or while billing is
    off."""
    now = timezone.now()
    ending = Subscription.objects.filter(
        in_trial=True, renews=True, expires_at__gt=now, expires_at__lte=now + TRIAL_NOTICE
    )
    return ending if settings.BILLING_ENABLED else ending.none()


def stores_of(references):
    """{reference: the store that sells it}, from the events kept: isik's subscription doesn't say."""
    backend = store_backend()
    told = InboundEvent.objects.filter(**{f"{backend.reference_lookup}__in": references})
    named = told.order_by("received_at").values_list(backend.reference_lookup, backend.store_lookup)
    return {reference: store for reference, store in named if store}


def remind():
    """Reminds each trial once for the end it has: one the store moved is told of again. Returns how many."""
    sent = 0
    with transaction.atomic():
        # Locked, so a renewal arriving meanwhile waits, and so does a second run.
        due = list(turning().select_for_update())
        stores = stores_of([subscription.reference for subscription in due]) if due else {}
        for subscription in due:
            reminder = {"subscription": subscription.reference, "until": subscription.expires_at.isoformat()}
            if Notice.objects.filter(kind__name=TRIAL_ENDING, snapshot__contains=reminder).exists():
                continue
            user, store = str(subscription.holder_id), stores.get(subscription.reference)
            raise_notice(TRIAL_ENDING, snapshot={**reminder, "user": user, "store": store})
            sent += 1
    return sent
