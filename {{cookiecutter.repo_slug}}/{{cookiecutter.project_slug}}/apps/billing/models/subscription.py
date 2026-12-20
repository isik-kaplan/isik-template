from django.utils.translation import gettext_lazy as _
from isik.django.apps.billing.bases import AbstractSubscription

from apps.common.models.base import primary_key


class Subscription(AbstractSubscription):
    """For showing: the feature grants it settles decide access, never this."""

    id = primary_key()

    class Meta(AbstractSubscription.Meta):
        db_table = "billing_subscription"
        verbose_name = _("subscription")
        verbose_name_plural = _("subscriptions")
