from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.common.models.base import BaseModel


class DirectInvitationGroup(BaseModel):
    """A group accepting an invitation puts somebody in: `DirectInvitation.grants_groups` goes through this."""

    invitation = models.ForeignKey(
        "invitations.DirectInvitation",
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("invitation"),
        help_text="The invitation that joins them to it.",
        db_comment="The invitation; deleting it takes the groups it joins.",
    )
    group = models.ForeignKey(
        "users.Group",
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("group"),
        help_text="The group accepting joins.",
        db_comment="The group; deleting it drops it from every invitation.",
    )

    class Meta:
        db_table = "invitations_direct_invitation_groups"
        verbose_name = _("invitation group")
        verbose_name_plural = _("invitation groups")
        constraints = [models.UniqueConstraint(fields=["invitation", "group"], name="invitations_direct_groups_once")]
