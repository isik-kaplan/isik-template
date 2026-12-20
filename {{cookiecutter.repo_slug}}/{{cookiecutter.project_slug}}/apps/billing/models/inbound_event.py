from django.utils.translation import gettext_lazy as _
from isik.django.apps.inbound.bases import AbstractInboundEvent

from apps.common.models.base import primary_key


class InboundEvent(AbstractInboundEvent):
    """A store's webhook as it arrived, kept until it's handled: what RevenueCat told, once per event."""

    id = primary_key()

    class Meta(AbstractInboundEvent.Meta):
        db_table = "billing_inbound_event"
        verbose_name = _("inbound event")
        verbose_name_plural = _("inbound events")
