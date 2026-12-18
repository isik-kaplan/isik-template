import pgtrigger
from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events

from apps.common.fields import EncryptedField
from apps.common.models.base import BaseModel
from apps.common.triggers import BuiltTrigger
from apps.invitations import sql


@track_events()
class PublicInvitation(BaseModel):
    """A join link: whoever holds it may sign up through it. It has no rights columns, so it can grant none."""

    token_hash = models.CharField(
        verbose_name=_("token hash"),
        max_length=64,
        unique=True,
        editable=False,
        help_text=_("A digest of the link's token, which a holder is found by."),
        db_comment="SHA-256 of the token: the enciphered copy can't be looked up, being non-deterministic.",
    )
    # Kept so the link can be copied again rather than reissued; in the clear without a key.
    token = EncryptedField(
        verbose_name=_("token"),
        blank=True,
        default="",
        editable=False,
        plaintext_without_a_key=True,
        help_text=_("The link's token, so it can be shared again."),
        db_comment="The token, enciphered when CREDENTIAL_KEY is set.",
    )
    label = models.CharField(
        verbose_name=_("label"),
        max_length=255,
        help_text=_("What you call this link. Only people who manage links see it."),
        db_comment="Tells two links apart; never shown to whoever opens one.",
    )
    # The page it opens needs no sign-in, so naming the issuer to whoever it reached is opted into.
    names_issuer = models.BooleanField(
        verbose_name=_("names issuer"),
        default=False,
        help_text=_("Tells whoever opens the link who made it, by name only."),
        db_comment="Off by default: the landing page is public.",
    )
    is_revoked = models.BooleanField(
        verbose_name=_("revoked"),
        default=False,
        help_text=_("Shuts the link for good."),
        db_comment="One way: a trigger refuses turning it back off.",
    )
    expires_at = models.DateTimeField(
        verbose_name=_("expires at"),
        null=True,
        blank=True,
        help_text=_("When it stops working. Empty never lapses."),
        db_comment="Null never lapses.",
    )
    max_uses = models.PositiveIntegerField(
        verbose_name=_("max uses"),
        null=True,
        blank=True,
        help_text=_("How many people may sign up through it. Empty is unlimited."),
        db_comment="Null is unlimited; counted under a row lock by the redemption trigger.",
    )
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("issued by"),
        help_text=_("Who made it. Empty once that account is gone."),
        db_comment="The issuer; null once their account is deleted.",
    )

    class Meta:
        db_table = "invitations_public_invitation"
        verbose_name = _("join link")
        verbose_name_plural = _("join links")
        constraints = [
            models.CheckConstraint(
                condition=models.Q(max_uses__isnull=True) | models.Q(max_uses__gte=1),
                name="a_join_link_allows_a_use",
                violation_error_message=_("A link nobody may use lets nobody in. Leave the limit empty for unlimited."),
            ),
            models.CheckConstraint(
                condition=~models.Q(label=""),
                name="a_join_link_has_a_label",
                violation_error_message=_("Give the link a name, to tell it from the next one."),
            ),
        ]
        triggers = [
            BuiltTrigger(
                name="refuse_a_join_link_without_an_issuer",
                when=pgtrigger.Before,
                operation=pgtrigger.Insert,
                build=sql.refuse_a_join_link_without_an_issuer,
            ),
            BuiltTrigger(
                name="refuse_deleting_a_used_join_link",
                when=pgtrigger.Before,
                operation=pgtrigger.Delete,
                build=sql.refuse_deleting_a_used_join_link,
            ),
            BuiltTrigger(
                name="refuse_unrevoking_a_join_link",
                when=pgtrigger.Before,
                operation=pgtrigger.Update,
                build=sql.refuse_unrevoking_a_join_link,
            ),
            BuiltTrigger(
                name="refuse_an_expiry_in_the_past",
                when=pgtrigger.Before,
                operation=pgtrigger.Insert | pgtrigger.Update,
                build=sql.refuse_an_expiry_in_the_past,
            ),
        ]

    def __str__(self):
        return self.label
