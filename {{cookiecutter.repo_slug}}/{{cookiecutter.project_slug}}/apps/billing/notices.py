"""What a store event tells the person: nothing, unless their payment failed, their subscription ended or their
purchase was refunded. The stores send the receipts."""

from django.utils import timezone
from isik.django.apps.billing.backends import EventKind
from isik.django.apps.features.bases import GrantStatus
from isik.django.apps.notifications.kinds import raise_notice

from apps.billing.models import Subscription
from apps.features.models import FeatureGrant
from apps.notifications.kinds import SUBSCRIPTION_CHANGED
from apps.notifications.models import Notice


PAYMENT_FAILED, ENDED, REFUNDED = SUBSCRIPTION_CHANGED.variants
# RevenueCat's reasons, on a cancellation and an expiry alike.
UNPAID = "BILLING_ERROR"
GIVEN_BACK = "CUSTOMER_SUPPORT"
# Paused by the person themselves, who starts it again when they like.
PAUSED = "SUBSCRIPTION_PAUSED"


def news(event, reason):
    """The variant `event` is told as, or None. One failed payment or refund arrives as two events, in either order."""
    if event.kind == EventKind.REFUNDED or (event.kind == EventKind.EXPIRED and reason == GIVEN_BACK):
        return REFUNDED
    if event.kind == EventKind.BILLING_ISSUE or (event.kind == EventKind.CANCELLED and reason == UNPAID):
        return PAYMENT_FAILED
    if event.kind == EventKind.EXPIRED and reason != PAUSED:
        return ENDED
    return None


def tell(inbound, event, *, applied):
    """`applied` is whether isik took the event: not one older than the last it took."""
    told = inbound.payload["event"]
    reason = told.get("cancel_reason") or told.get("expiration_reason")
    variant = news(event, reason)
    # Overtaken by a newer event, a failure or an end is no longer true. A refund still happened.
    if variant is None or not (applied or variant == REFUNDED):
        return
    # apply() holds this row until we commit, so two events of one purchase never both find nothing told.
    subscription = Subscription.objects.filter(reference=event.reference).first()
    if subscription is None:
        return
    purchase = told.get("transaction_id") or inbound.event_id
    said_already = (ENDED, REFUNDED) if variant == ENDED else (variant,)
    earlier = Notice.objects.filter(kind__name=SUBSCRIPTION_CHANGED, variant__in=said_already)
    if earlier.filter(snapshot__purchase=purchase).exists():
        return
    standing = FeatureGrant.objects.filter(reference=event.reference, status=GrantStatus.ACTIVE)
    raise_notice(
        SUBSCRIPTION_CHANGED,
        variant=variant,
        snapshot={
            "user": str(subscription.holder_id),
            "purchase": purchase,
            "store": told.get("store"),
            "unpaid": reason == UNPAID,
            "access": standing.exclude(expires_at__lte=timezone.now()).exists(),
        },
    )
