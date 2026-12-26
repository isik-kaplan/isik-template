from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


class OneOffReceipt(BaseModel):
    """That a person was told something code says once: their first order, their first day."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("user"),
        help_text=_("Who was told."),
        db_comment="Who was told.",
    )
    key = models.SlugField(
        max_length=100,
        db_index=False,
        verbose_name=_("key"),
        help_text=_("What they were told, as the code names it."),
        db_comment="The name tell_once() was given.",
    )

    class Meta:
        db_table = "notifications_one_off_receipt"
        verbose_name = _("one-off receipt")
        verbose_name_plural = _("one-off receipts")
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="notifications_told_once")]
