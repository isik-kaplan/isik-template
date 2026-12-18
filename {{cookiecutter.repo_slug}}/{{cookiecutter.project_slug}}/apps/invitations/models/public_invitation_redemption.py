import pgtrigger
from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel
from apps.common.triggers import BuiltTrigger
from apps.invitations import sql


class PublicInvitationRedemption(BaseModel):
    """Somebody who signed up through a join link: what a use limit counts, and who came in by which link."""

    # PROTECT: revoking a link shared too widely is exactly when this record is wanted.
    invitation = models.ForeignKey(
        "invitations.PublicInvitation",
        on_delete=models.PROTECT,
        related_name="redemptions",
        related_query_name="redemptions",
        verbose_name=_("join link"),
        help_text=_("The link they signed up through."),
        db_comment="The link used; protected, so who came in by it outlives revoking it.",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("user"),
        help_text=_("Who signed up through it."),
        db_comment="The account made through the link; goes with it.",
    )

    class Meta:
        db_table = "invitations_public_invitation_redemption"
        verbose_name = _("join link use")
        verbose_name_plural = _("join link uses")
        constraints = [
            models.UniqueConstraint(fields=["invitation", "user"], name="a_join_link_is_used_once_per_person")
        ]
        triggers = [
            BuiltTrigger(
                name="refuse_a_use_of_a_shut_join_link",
                when=pgtrigger.Before,
                operation=pgtrigger.Insert,
                declare=sql.REDEMPTION_DECLARE,
                build=sql.refuse_a_use_of_a_shut_join_link,
            )
        ]
