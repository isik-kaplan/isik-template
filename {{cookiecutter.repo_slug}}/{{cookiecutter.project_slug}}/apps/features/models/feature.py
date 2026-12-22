from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.features import bases


class Feature(bases.AbstractFeature):
    offered = models.BooleanField(
        default=False,
        help_text=_("Whether anybody may read what it changes, signed in or not: a plan on a pricing page."),
        db_comment="Whether its summary - what holding it changes - is public, as an offered plan's is.",
        verbose_name=_("offered"),
    )

    class Meta(bases.AbstractFeature.Meta):
        db_table = "features_feature"
        verbose_name = _("feature")
        verbose_name_plural = _("features")
