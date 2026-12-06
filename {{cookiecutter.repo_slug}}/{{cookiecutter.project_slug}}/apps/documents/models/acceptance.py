from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


class Acceptance(BaseModel):
    """That an account agreed to a document, as it read then and in the language it read it in."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="acceptances",
        related_query_name="acceptances",
        help_text=_("The account that agreed."),
        db_comment="The account that agreed.",
        verbose_name=_("user"),
    )
    text = models.ForeignKey(
        "documents.DocumentText",
        on_delete=models.PROTECT,
        related_name="acceptances",
        related_query_name="acceptances",
        help_text=_("The published text agreed to: one version of one document, in one language."),
        db_comment="The published text agreed to: one version of one document, in one language.",
        verbose_name=_("text"),
    )
    accepted_at = models.DateTimeField(
        default=timezone.now,
        help_text=_("When it was agreed to."),
        db_comment="When the account agreed to the text.",
        verbose_name=_("accepted at"),
    )

    class Meta:
        db_table = "documents_acceptance"
        verbose_name = _("acceptance")
        verbose_name_plural = _("acceptances")
        constraints = [models.UniqueConstraint(fields=["user", "text"], name="documents_acceptance_user_text")]
