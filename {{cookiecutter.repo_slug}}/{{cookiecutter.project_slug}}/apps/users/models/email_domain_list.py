from django.contrib.postgres.fields import ArrayField
from django.contrib.postgres.indexes import GinIndex
from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events

from apps.common.models.base import BaseModel


# A list of thousands isn't copied into the history each day: how many domains there were is.
@track_events(exclude=["domains", "fetched_at", "updated_at"])
class EmailDomainList(BaseModel):
    """Email domains staff refuse, or let in whatever another list says: typed in, or read from a link every day.
    Used only while temporary addresses are refused (apps.users.temporary_emails)."""

    class Effect(models.TextChoices):
        REFUSE = "refuse", _("Refuse")
        ALLOW = "allow", _("Always allow")

    name = models.CharField(
        max_length=100,
        unique=True,
        verbose_name=_("name"),
        help_text=_("What it reads as in the admin."),
        db_comment="Unique; what staff call it.",
    )
    effect = models.CharField(
        max_length=16,
        choices=Effect.choices,
        default=Effect.REFUSE,
        verbose_name=_("what it does"),
        help_text=_("A domain on any list that always allows is let in, whichever other list has it."),
        db_comment="refuse, or allow, which wins over every list that refuses.",
    )
    url = models.URLField(
        max_length=500,
        blank=True,
        verbose_name=_("link"),
        help_text=_("Read every day: plain text, a domain a line. Empty for a list typed in here."),
        db_comment="Where the domains are read from; empty when they are typed in.",
    )
    text = models.TextField(
        max_length=2_000_000,
        blank=True,
        verbose_name=_("domains"),
        help_text=_("A domain a line. What follows a # is a note."),
        db_comment="The domains as typed, notes and all; empty when they are read from a link.",
    )
    domains = ArrayField(
        models.CharField(max_length=253),
        default=list,
        editable=False,
        verbose_name=_("domains in force"),
        help_text=_("Worked out from what was typed, or last read from the link."),
        db_comment="The domains in force, worked out from text or last read from url.",
    )
    domain_count = models.PositiveIntegerField(
        default=0,
        editable=False,
        verbose_name=_("domains"),
        help_text=_("How many domains are in force."),
        db_comment="How many domains are in force.",
    )
    fetched_at = models.DateTimeField(
        null=True,
        editable=False,
        verbose_name=_("last read"),
        help_text=_("When the link was last read. Empty for never, or for a list typed in."),
        db_comment="When url was last read with domains in it; null for never, or a list typed in.",
    )
    problem = models.CharField(
        max_length=200,
        blank=True,
        editable=False,
        verbose_name=_("problem"),
        help_text=_("Why the link could not be read the last time. The domains read before it stay in force."),
        db_comment="Why url could not be read the last time; the domains read before it stay in force.",
    )

    class Meta:
        db_table = "users_email_domain_list"
        verbose_name = _("email domain list")
        verbose_name_plural = _("email domain lists")
        indexes = [GinIndex(fields=["domains"], name="email_domain_list_domains")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(url="") | models.Q(text=""),
                name="email_domain_list_one_source",
                violation_error_message=_("A list is typed in or read from a link, not both."),
                violation_error_code="one_source",
            )
        ]

    def __str__(self):
        return self.name

    def hold(self, domains):
        """Puts `domains` in force; saving is the caller's."""
        self.domains, self.domain_count = domains, len(domains)
