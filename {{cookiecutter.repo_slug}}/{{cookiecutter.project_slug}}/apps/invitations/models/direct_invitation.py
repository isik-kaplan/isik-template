import pgtrigger
from django.conf import settings
from django.db import models
from django.db.models.functions import Lower
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events

from apps.common.models.base import BaseModel
from apps.common.triggers import BuiltTrigger
from apps.invitations import sql


@track_events()
class DirectInvitation(BaseModel):
    """One person, invited by address, with the rights they arrive holding.

    Kept once answered, so who invited whom stays a join; withdrawn unanswered, it is deleted.
    """

    class Status(models.TextChoices):
        PENDING = "pending", _("Pending")
        ACCEPTED = "accepted", _("Accepted")
        DECLINED = "declined", _("Declined")

    email = models.EmailField(
        verbose_name=_("email"),
        help_text=_("Where it is sent."),
        db_comment="The address it was mailed to; strict_to_email decides whether acceptance must match it.",
    )
    token_hash = models.CharField(
        verbose_name=_("token hash"),
        max_length=64,
        unique=True,
        editable=False,
        help_text=_("A digest of the token mailed to the address; the token itself is never kept."),
        db_comment="SHA-256 of the mailed token, which is what a holder is found by.",
    )
    expires_at = models.DateTimeField(
        verbose_name=_("expires at"),
        null=True,
        blank=True,
        help_text=_("When it stops working. Empty never lapses."),
        db_comment="Null never lapses.",
    )
    # Otherwise the token alone is the credential, and a forwarded mail works for whoever it reached.
    strict_to_email = models.BooleanField(
        verbose_name=_("strict to email"),
        default=True,
        help_text=_("Whoever accepts must sign up with the address it was sent to."),
        db_comment="False lets the token alone be enough, for somebody signing up at another address.",
    )
    grants_is_staff = models.BooleanField(
        verbose_name=_("grants staff"),
        default=False,
        help_text=_("Accepting makes them staff, if the issuer may still grant it."),
        db_comment="Checked against the issuer again at acceptance.",
    )
    grants_is_superuser = models.BooleanField(
        verbose_name=_("grants superuser"),
        default=False,
        help_text=_("Accepting makes them a superuser, if the issuer still is one."),
        db_comment="Checked against the issuer again at acceptance.",
    )
    grants_permissions = models.ManyToManyField(
        "auth.Permission",
        through="invitations.DirectInvitationPermission",
        related_name="+",
        blank=True,
        verbose_name=_("grants permissions"),
        help_text=_("What accepting grants them directly."),
    )
    grants_groups = models.ManyToManyField(
        "users.Group",
        through="invitations.DirectInvitationGroup",
        related_name="+",
        blank=True,
        verbose_name=_("grants groups"),
        help_text=_("The groups accepting puts them in."),
    )
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("issued by"),
        help_text=_("Who sent it. Empty once that account is gone, and then it grants nothing."),
        db_comment="The issuer; null once their account is deleted.",
    )
    status = models.CharField(
        verbose_name=_("status"),
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        help_text=_("Only a pending one can still be accepted or declined."),
        db_comment="pending, then accepted or declined, never back.",
    )
    accepted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("accepted by"),
        help_text=_("The account it made. Empty once that account is gone."),
        db_comment="The account made by accepting; null once it is deleted.",
    )

    # Granted in other tables, so the row's version must cover them.
    concurrency_relations = ("grants_permissions", "grants_groups")

    class Meta:
        db_table = "invitations_direct_invitation"
        verbose_name = _("invitation")
        verbose_name_plural = _("invitations")
        constraints = [
            models.UniqueConstraint(
                Lower("email"),
                condition=models.Q(status="pending"),
                name="one_pending_invitation_per_address",
                violation_error_message=_("That address already has an invitation waiting. Withdraw it first."),
            ),
            models.CheckConstraint(
                condition=~models.Q(status="accepted") | models.Q(accepted_by__isnull=False),
                name="an_accepted_invitation_names_who_accepted",
                violation_error_message=_("An accepted invitation records who accepted it."),
            ),
        ]
        triggers = [
            pgtrigger.FSM(
                name="invitation_status_moves_forward",
                field="status",
                transitions=[("pending", "accepted"), ("pending", "declined")],
            ),
            BuiltTrigger(
                name="refuse_a_malformed_new_invitation",
                when=pgtrigger.Before,
                operation=pgtrigger.Insert,
                build=sql.refuse_a_malformed_new_invitation,
            ),
            BuiltTrigger(
                name="refuse_deleting_an_answered_invitation",
                when=pgtrigger.Before,
                operation=pgtrigger.Delete,
                build=sql.refuse_deleting_an_answered_invitation,
            ),
        ]

    def __str__(self):
        return f"{self.email} ({self.status})"
