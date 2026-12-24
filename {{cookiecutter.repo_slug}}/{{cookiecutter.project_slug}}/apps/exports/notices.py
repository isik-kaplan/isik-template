"""What a person hears of their export: that it is ready, and where to download it, or that theirs failed."""

from django.conf import settings
from django.dispatch import receiver
from isik.django.apps.exports.signals import export_failed, export_ready
from isik.django.apps.notifications.kinds import raise_notice

from apps.notifications.kinds import DATA_EXPORT


READY, FAILED = DATA_EXPORT.variants
# The page, where they sign in, never the file.
PAGE = "/profile/details#data-export"


@receiver(export_ready)
def tell_it_is_ready(sender, export, **kwargs):
    raise_notice(
        DATA_EXPORT,
        variant=READY,
        snapshot={
            "user": str(export.user_id),
            "by_staff": export.by_staff,
            "until": export.expires_at.date().isoformat(),
            "page": settings.FRONTEND_ORIGIN + PAGE,
        },
    )


@receiver(export_failed)
def tell_theirs_failed(sender, export, **kwargs):
    # One staff asked for is staff's to ask for again: the person never knew of it.
    if not export.by_staff:
        raise_notice(
            DATA_EXPORT,
            variant=FAILED,
            snapshot={"user": str(export.user_id), "page": settings.FRONTEND_ORIGIN + PAGE},
        )
