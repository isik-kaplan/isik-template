"""RevenueCat's events. The app signs into it with the account's id, so that is who an event names."""

from itertools import chain

from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _
from isik.django.apps.billing.revenuecat import KINDS, RevenueCat

from apps.billing.store_backend import Purchase, Reason, Step, StoreBackend


class RevenueCatEventType(models.TextChoices):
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


# On a cancellation and an expiry alike.
REASONS = {
    "BILLING_ERROR": Reason.UNPAID,
    "CUSTOMER_SUPPORT": Reason.GIVEN_BACK,
    "SUBSCRIPTION_PAUSED": Reason.PAUSED,
}
STEPS = {"RENEWAL": Step.RENEWED, "PRODUCT_CHANGE": Step.SWITCHED}
ONE = ("app_user_id", "original_app_user_id")
# The receiving side of a transfer first: the purchase is theirs now.
SEVERAL = ("aliases", "transferred_to", "transferred_from")


class RevenueCatStore(StoreBackend, RevenueCat):
    handled = tuple(KINDS)
    event_types = RevenueCatEventType
    reference_lookup = "payload__event__original_transaction_id"
    store_lookup = "payload__event__store"

    def purchase(self, payload):
        told = payload["event"]
        return Purchase(
            reference=told.get("transaction_id"),
            reason=REASONS.get(told.get("cancel_reason") or told.get("expiration_reason")),
            step=Step.CONVERTED if told.get("is_trial_conversion") else STEPS.get(told["type"]),
            product=told.get("new_product_id") or told.get("product_id") or "",
        )

    def account_ids(self, payload):
        told = (payload or {}).get("event", {})
        several = [told[field] for field in SEVERAL if isinstance(told.get(field), list)]
        return [*(told.get(field) for field in ONE), *chain.from_iterable(several)]

    def about(self, person):
        named = Q()
        for field in ONE:
            named |= Q(**{f"payload__event__{field}": str(person)})
        for field in SEVERAL:
            named |= Q(**{f"payload__event__{field}__contains": [str(person)]})
        return named
