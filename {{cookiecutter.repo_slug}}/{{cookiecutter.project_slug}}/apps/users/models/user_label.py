from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


# No history of its own, which would keep somebody's labels after they are erased.
class UserLabel(BaseModel):
    """A label on an account: `User.labels` goes through this."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="labellings",
        related_query_name="labellings",
        verbose_name=_("user"),
        help_text="Whose account carries it.",
        db_comment="The labelled account; its labels go with it.",
    )
    label = models.ForeignKey(
        "users.Label",
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("label"),
        help_text="The label it carries.",
        db_comment="The label; deleting it takes it off every account.",
    )
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("added by"),
        help_text="Who put it there, or empty: code did, or their account is gone.",
        db_comment="The staff account that added it; null when code did, or once that account is deleted.",
    )

    class Meta:
        db_table = "users_user_labels"
        verbose_name = _("account label")
        verbose_name_plural = _("account labels")
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["user", "label"], name="users_user_labels_once")]
