from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events
from isik.django.apps.notifications.audience import bases

from apps.common.models.base import primary_key
from apps.notifications.keys import kind_key


# A narrowing decides what everyone is sent, so its history is kept.
@track_events()
class KindNarrowing(bases.AbstractKindNarrowing):
    id = primary_key()
    kind = kind_key()

    class Meta(bases.AbstractKindNarrowing.Meta):
        db_table = "notifications_kind_narrowing"
        verbose_name = _("kind narrowing")
        verbose_name_plural = _("kind narrowings")
