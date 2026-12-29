"""Takes the store's events in place of isik's own handler, which only applies them: here the person is told too."""

from django.conf import settings
from isik.django.apps.billing.operations import apply
from isik.django.apps.inbound.sources import handles

from apps.billing.notices import tell
from apps.billing.store_backend import store_backend


store = store_backend()


@handles(store.name, *store.handled)
def apply_and_tell(inbound):
    event = store.event(inbound.payload)
    subscription = apply(event, source=store.name, received_at=inbound.received_at)
    if settings.BILLING_ENABLED:
        tell(inbound, event, store.purchase(inbound.payload), subscription)
