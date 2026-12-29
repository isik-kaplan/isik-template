"""What a store event tells the person, and only once. The stores send the receipts."""

from django.utils import timezone
from isik.django.apps.billing import conf
from isik.django.apps.billing.backends import EventKind
from isik.django.apps.features.bases import GrantStatus
from isik.django.apps.notifications.kinds import raise_notice

from apps.billing.models import Subscription
from apps.billing.store_backend import Reason, Step
from apps.features.models import FeatureGrant
from apps.notifications.kinds import SUBSCRIPTION_CHANGED, SUBSCRIPTION_RENEWED, SUBSCRIPTION_UPDATED
from apps.notifications.models import Notice


PAYMENT_FAILED, ENDED, REFUNDED, TRIAL_ENDED = SUBSCRIPTION_CHANGED.variants
STARTED, TRIAL_CONVERTED, SWITCHED, CANCELLED, TRIAL_CANCELLED = SUBSCRIPTION_UPDATED.variants
(RENEWED,) = SUBSCRIPTION_RENEWED.variants
RENEWALS = {
    Step.RENEWED: (SUBSCRIPTION_RENEWED, RENEWED),
    Step.CONVERTED: (SUBSCRIPTION_UPDATED, TRIAL_CONVERTED),
    Step.SWITCHED: (SUBSCRIPTION_UPDATED, SWITCHED),
}
# Done by the person, who may do it again within one payment: each time is news.
REPEATED = (SWITCHED, CANCELLED, TRIAL_CANCELLED)


def _is_over(event):
    return event.expires_at is not None and event.expires_at + conf.setting("LEEWAY") <= timezone.now()


def news(event, purchase):
    """The kind and the variant `event` is told as, or None. One failed payment or refund arrives as two events, in
    either order."""
    reason = purchase.reason
    if event.kind == EventKind.REFUNDED or (event.kind == EventKind.EXPIRED and reason == Reason.GIVEN_BACK):
        return SUBSCRIPTION_CHANGED, REFUNDED
    if event.kind == EventKind.BILLING_ISSUE or (event.kind == EventKind.CANCELLED and reason == Reason.UNPAID):
        # Told once the plan is over, there is nothing left to pay for.
        return None if _is_over(event) else (SUBSCRIPTION_CHANGED, PAYMENT_FAILED)
    if reason == Reason.PAUSED:
        return None
    if event.kind == EventKind.EXPIRED:
        return SUBSCRIPTION_CHANGED, TRIAL_ENDED if event.in_trial else ENDED
    # The rest name the day the plan runs to, and are no news once it has passed.
    if event.expires_at is None or event.expires_at <= timezone.now():
        return None
    if event.kind == EventKind.CANCELLED:
        return SUBSCRIPTION_UPDATED, TRIAL_CANCELLED if event.in_trial else CANCELLED
    if event.kind == EventKind.STARTED and not event.in_trial:
        return SUBSCRIPTION_UPDATED, STARTED
    return RENEWALS.get(purchase.step)


def tell(inbound, event, purchase, subscription):
    """`subscription` is the one isik applied the event to, or None: for one older than the last it took, or about
    nobody here."""
    kind, variant = news(event, purchase) or (None, None)
    # Overtaken by a newer event, none of it is true any more. A refund still happened.
    if variant == REFUNDED and subscription is None and event.reference:
        subscription = Subscription.objects.filter(reference=event.reference).first()
    if kind is None or subscription is None:
        return
    # apply() holds the subscription's row until we commit, so two events of one purchase never both find nothing told.
    reference = inbound.event_id if variant in REPEATED else purchase.reference or inbound.event_id
    said_already = (variant, REFUNDED) if variant in (ENDED, TRIAL_ENDED) else (variant,)
    earlier = Notice.objects.filter(kind__name=kind, variant__in=said_already)
    if earlier.filter(snapshot__purchase=reference).exists():
        return
    said = {"user": str(subscription.holder_id), "purchase": reference, "store": subscription.store}
    raise_notice(kind, variant=variant, snapshot={**said, **_details(kind, event, purchase, subscription)})


def _details(kind, event, purchase, subscription):
    if kind != SUBSCRIPTION_CHANGED:
        period = conf.setting("PERIODS").get(purchase.product, "")
        return {"until": event.expires_at.isoformat(), "time_zone": subscription.holder.time_zone, "period": period}
    standing = FeatureGrant.objects.filter(reference=subscription.reference, status=GrantStatus.ACTIVE)
    return {
        "unpaid": purchase.reason == Reason.UNPAID,
        "access": standing.exclude(expires_at__lte=timezone.now()).exists(),
    }
