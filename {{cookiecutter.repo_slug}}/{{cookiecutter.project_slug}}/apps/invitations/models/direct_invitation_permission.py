from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


class DirectInvitationPermission(BaseModel):
    """A permission accepting an invitation grants: `DirectInvitation.grants_permissions` goes through this."""

    invitation = models.ForeignKey(
        "invitations.DirectInvitation",
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("invitation"),
        help_text="The invitation that grants it.",
        db_comment="The invitation; deleting it takes what it grants.",
    )
    permission = models.ForeignKey(
        "auth.Permission",
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("permission"),
        help_text="The permission accepting grants.",
        db_comment="The permission; a retired one drops out of every invitation.",
    )

    class Meta:
        db_table = "invitations_direct_invitation_permissions"
        verbose_name = _("invitation permission")
        verbose_name_plural = _("invitation permissions")
        constraints = [
            models.UniqueConstraint(fields=["invitation", "permission"], name="invitations_direct_permissions_once")
        ]
