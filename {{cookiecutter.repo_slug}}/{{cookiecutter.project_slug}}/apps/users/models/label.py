from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events

from apps.common.models.base import BaseModel


@track_events()
class Label(BaseModel):
    """A mark staff put on accounts to find them again. It changes nothing about the account that carries it."""

    slug = models.SlugField(
        max_length=50,
        unique=True,
        verbose_name=_("slug"),
        help_text=_("What code and a filtered list's address call it."),
        db_comment="Unique; code that labels accounts names the label by this.",
    )
    name = models.CharField(
        max_length=100,
        verbose_name=_("name"),
        help_text=_("What it reads as beside an account."),
        db_comment="Shown as a badge in the admin.",
    )
    reason = models.TextField(
        max_length=1000,
        blank=True,
        verbose_name=_("reason"),
        help_text=_("Why an account gets it, shown on the page of everybody who has it."),
        db_comment="Free text for staff, about the label rather than one account.",
    )

    class Meta:
        db_table = "users_label"
        verbose_name = _("label")
        verbose_name_plural = _("labels")

    def __str__(self):
        return self.name
