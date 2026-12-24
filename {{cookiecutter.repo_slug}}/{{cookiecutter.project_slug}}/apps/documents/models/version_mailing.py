from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


class VersionMailing(BaseModel):
    """How far the mail about a published version has got. Moved in the transaction that writes each batch's notices,
    so a crash or a retry goes on exactly where it stopped."""

    version = models.OneToOneField(
        "documents.DocumentVersion",
        on_delete=models.CASCADE,
        related_name="mailing",
        related_query_name="mailing",
        help_text=_("The published version everybody is mailed about."),
        db_comment="The published version every active account is mailed about, once.",
        verbose_name=_("version"),
    )
    last_user = models.UUIDField(
        null=True,
        blank=True,
        help_text=_("The last account of the batch before, or empty before the first and once finished."),
        db_comment="A users_user id; accounts are taken in the order of theirs. Not a key: the account may be deleted.",
        verbose_name=_("last user"),
    )
    finished_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text=_("When everybody had been mailed; empty while some are still to be."),
        db_comment="When the last batch was written; null while accounts are still to be mailed.",
        verbose_name=_("finished at"),
    )

    class Meta:
        db_table = "documents_version_mailing"
        verbose_name = _("version mailing")
        verbose_name_plural = _("version mailings")
