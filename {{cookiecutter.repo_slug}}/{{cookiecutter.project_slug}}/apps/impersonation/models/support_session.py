import pgtrigger
from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events
from isik.django.apps.notifications.audiences import Field
from isik.django.apps.notifications.channels import Channel
from isik.django.apps.notifications.choices import Policy
from isik.django.apps.notifications.kinds import notifies

from apps.common.models.base import BaseModel
from apps.notifications.kinds import SUPPORT_SESSION_STARTED, sent_on


# The person is told every time, and can't turn it off: they may not refuse a support session, only see it.
@track_events()
@notifies(
    SUPPORT_SESSION_STARTED,
    on=pgtrigger.Insert,
    snapshot=["user", "impersonator_label"],
    audience=Field("user"),
    channels=sent_on(Policy.MANDATORY, Channel.INBOX, Channel.EMAIL),
)
class SupportSession(BaseModel):
    """A time somebody from support signed in as this person: who, when, and the session it was."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="support_sessions",
        related_query_name="support_sessions",
        verbose_name=_("user"),
        help_text="The person support signed in as.",
        db_comment="The account signed in as; its support sessions go with it.",
    )
    impersonator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("impersonator"),
        help_text="Who from support signed in, while their account exists.",
        db_comment="The staff account that signed in as the user; null once that account is deleted.",
    )
    impersonator_label = models.CharField(
        verbose_name=_("impersonator label"),
        max_length=255,
        help_text="What the person from support was called then, kept after their account goes.",
        db_comment="The impersonator's display name when the session started.",
    )
    # The session's row, not its key: history keeps every column, and a live key there would sign anybody in.
    user_session = models.ForeignKey(
        "usersessions.UserSession",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("user session"),
        help_text="The session it ran in, so the person's sessions list can mark it, while that session lasts.",
        db_comment="The allauth user session the impersonation ran under; null once it ends.",
    )
    ended_at = models.DateTimeField(
        verbose_name=_("ended at"),
        null=True,
        blank=True,
        help_text="When support stopped or signed out; empty while it goes on.",
        db_comment="When the impersonation ended; null while it is running.",
    )

    class Meta:
        db_table = "users_support_session"
        verbose_name = _("support session")
        verbose_name_plural = _("support sessions")
        ordering = ["-created_at"]
