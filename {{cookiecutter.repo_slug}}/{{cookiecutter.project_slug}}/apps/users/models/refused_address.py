from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


# No history of its own, which would keep somebody's address after they are erased.
class RefusedAddress(BaseModel):
    """An address a mail server refused for good. Whether that is enough to stop writing to it is
    apps.users.refused_addresses'."""

    address = models.EmailField(
        unique=True,
        verbose_name=_("address"),
        help_text=_("The address, in lower case."),
        db_comment="Unique and in lower case; gone once confirmed, tried again, changed or erased.",
    )
    certain = models.BooleanField(
        default=False,
        verbose_name=_("doesn't exist"),
        help_text=_("Whether a server said there is no such address, which once is enough for."),
        db_comment="Whether a refusal said the mailbox or its domain doesn't exist.",
    )
    refusals = models.PositiveIntegerField(
        default=0,
        verbose_name=_("refusals"),
        help_text=_("How many emails to it were refused for good."),
        db_comment="Emails refused for good since the row was made; retries are none of their own.",
    )
    reason = models.TextField(
        max_length=1000,
        blank=True,
        verbose_name=_("what the server said"),
        help_text=_("The latest refusal, as the server worded it."),
        db_comment="The latest refusal's own text, cut to 1000 characters.",
    )
    refused_at = models.DateTimeField(
        verbose_name=_("refused at"),
        help_text=_("When the latest was refused."),
        db_comment="When the latest refusal came.",
    )

    class Meta:
        db_table = "users_refused_address"
        verbose_name = _("refused address")
        verbose_name_plural = _("refused addresses")
