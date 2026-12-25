"""What a store's webhook may tell, as RevenueCat names it, and how staff read it."""

from django.db import models
from django.utils.translation import gettext_lazy as _


class StoreEventType(models.TextChoices):
    INITIAL_PURCHASE = "INITIAL_PURCHASE", _("Initial purchase")
    RENEWAL = "RENEWAL", _("Renewal")
    CANCELLATION = "CANCELLATION", _("Cancellation")
    UNCANCELLATION = "UNCANCELLATION", _("Cancellation undone")
    NON_RENEWING_PURCHASE = "NON_RENEWING_PURCHASE", _("One-time purchase")
    SUBSCRIPTION_PAUSED = "SUBSCRIPTION_PAUSED", _("Subscription paused")
    SUBSCRIPTION_EXTENDED = "SUBSCRIPTION_EXTENDED", _("Subscription extended")
    EXPIRATION = "EXPIRATION", _("Expiration")
    BILLING_ISSUE = "BILLING_ISSUE", _("Billing issue")
    PRODUCT_CHANGE = "PRODUCT_CHANGE", _("Product change")
    TRANSFER = "TRANSFER", _("Transfer to another account")
    TEST = "TEST", _("Test")


def label_of(event_type: str) -> str:
    """How staff read `event_type`; one the store has added since reads as it was sent."""
    return str(dict(StoreEventType.choices).get(event_type, event_type))
