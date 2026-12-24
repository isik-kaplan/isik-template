from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


class ProfilePhoto(BaseModel):
    """Somebody's photo, as the square the server made of it. Never changed: another one is another row."""

    # Beside the user rather than on them, so a save made from an older copy of the user can't bring an old photo back.
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="photo",
        related_query_name="photo",
        verbose_name=_("user"),
        help_text="Whose photo it is.",
        db_comment="The account shown with this photo; one each, and it goes with them.",
    )
    image = models.ImageField(
        upload_to="profile-photos",
        verbose_name=_("image"),
        help_text="The picture, a square JPEG the server drew from what was uploaded.",
        db_comment="Its name in the default storage, which is private: the API decides who loads it.",
    )

    class Meta:
        db_table = "users_profile_photo"
        verbose_name = _("profile photo")
        verbose_name_plural = _("profile photos")
