from django.utils.translation import gettext_lazy as _
from isik.django.apps.inbound.bases import AbstractInboundEvent

from apps.common.models.base import primary_key


class InboundEvent(AbstractInboundEvent):
    """A webhook as it arrived, once per event: a mail server's report of an email it couldn't deliver."""

    id = primary_key()

    class Meta(AbstractInboundEvent.Meta):
        db_table = "notifications_inbound_event"
        verbose_name = _("inbound event")
        verbose_name_plural = _("inbound events")
