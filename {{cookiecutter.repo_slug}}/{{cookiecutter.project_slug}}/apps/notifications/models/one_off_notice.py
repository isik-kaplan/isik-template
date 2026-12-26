from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events

from apps.common.models.base import BaseModel


@track_events(exclude=["last_user", "reached", "updated_at"])
class OneOffNotice(BaseModel):
    """Something said once to the people it is for, as they are when it is sent: a planned outage, an announcement."""

    class Status(models.TextChoices):
        DRAFT = "draft", _("Draft")
        SENDING = "sending", _("Being sent")
        SENT = "sent", _("Sent")

    BOOKKEEPING_FIELDS = ("last_user", "reached")

    title = models.CharField(
        max_length=150,
        verbose_name=_("title"),
        help_text=_("The mail's subject, and the first line everywhere else."),
        db_comment="Plain text, in the one language it was written in.",
    )
    body = models.TextField(
        max_length=5000,
        verbose_name=_("body"),
        help_text=_("What it says, as plain text."),
        db_comment="Plain text; blank lines part its paragraphs.",
    )
    audience = models.JSONField(
        default=dict,
        blank=True,
        verbose_name=_("audience"),
        help_text=_("The People page's filters it goes to, each with its values; none is everybody."),
        db_comment="{filter: [value, ...]}, as apps.users.people_filters declares them. {} is every account.",
    )
    channels = ArrayField(
        models.CharField(max_length=20),
        verbose_name=_("channels"),
        help_text=_("Where it goes out: inbox, email or push."),
        db_comment="Channel names, among those the project turns on.",
    )
    forced = models.BooleanField(
        default=False,
        verbose_name=_("forced"),
        help_text=_("Whether it also reaches people who turned such notices off."),
        db_comment="True sends it as one_off_forced, which nobody can turn off. Never with marketing.",
    )
    marketing = models.BooleanField(
        default=False,
        verbose_name=_("marketing"),
        help_text=_("Whether it promotes something: it then reaches only people who asked for such notices."),
        db_comment="True sends it as one_off_marketing, off unless its person turned it on.",
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.DRAFT,
        verbose_name=_("status"),
        help_text=_("Whether it is still a draft, on its way, or sent."),
        db_comment="Frozen from sending on.",
    )
    sent_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("sent by"),
        help_text=_("Who sent it, or empty where code did."),
        db_comment="The staff member who sent it; null for a draft, code, or an account since erased.",
    )
    sending_from = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name=_("sending from"),
        help_text=_("When it was sent; accounts made later don't get it."),
        db_comment="Null while a draft. Bounds who it goes to by users_user.created_at.",
    )
    last_user = models.UUIDField(
        null=True,
        blank=True,
        verbose_name=_("last user"),
        help_text=_("The last account of the batch before."),
        db_comment="A users_user id; accounts are taken in the order of theirs. Not a key: it may be deleted.",
    )
    reached = models.PositiveIntegerField(
        default=0,
        verbose_name=_("reached"),
        help_text=_("How many people it has been written to so far."),
        db_comment="Accounts taken by the batches so far, before each one's own settings are applied.",
    )

    class Meta:
        db_table = "notifications_one_off_notice"
        verbose_name = _("one-off notice")
        verbose_name_plural = _("one-off notices")
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(forced=True, marketing=True),
                name="one_off_marketing_is_never_forced",
                violation_error_message=_("Marketing is never forced on somebody."),
            )
        ]

    def __str__(self):
        return self.title
