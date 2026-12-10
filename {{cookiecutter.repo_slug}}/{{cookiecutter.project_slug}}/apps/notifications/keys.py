"""The keys the audience's models declare themselves, since isik's bases leave them to the project."""

from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _


USER = _("user")


def user_key(described, verbose_name=USER):
    return models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=verbose_name,
        help_text=f"The user {described}.",
        db_comment=f"The user {described}.",
    )


def kind_key():
    return models.ForeignKey(
        # Lower case, as Django keeps it: a model name's case means nothing to the lookup.
        "notifications.noticekindpolicy",
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("kind"),
        help_text="The kind it's for.",
        db_comment="The kind it's for. Kinds are retired, never deleted.",
    )
