"""Takes RevenueCat's events in place of isik's own handler, which only applies them: here the person is told too."""

from django.conf import settings
from isik.django.apps.billing.operations import apply
from isik.django.apps.billing.revenuecat import KINDS, RevenueCat
from isik.django.apps.inbound.sources import handles

from apps.billing.notices import tell


@handles(RevenueCat.name, *KINDS)
def apply_and_tell(inbound):
    event = RevenueCat().event(inbound.payload)
    applied = apply(event, source=RevenueCat.name)
    if settings.BILLING_ENABLED:
        tell(inbound, event, applied=applied)
