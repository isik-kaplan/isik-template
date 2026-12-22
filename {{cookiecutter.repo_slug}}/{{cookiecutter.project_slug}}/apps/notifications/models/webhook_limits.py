from django.core.validators import MaxValueValidator
from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events
from isik.django.apps.features.effects import AbstractFeatureEffect, Combine, effect_field


@track_events()
class WebhookLimits(AbstractFeatureEffect):
    """How many webhook endpoints a person may register, by the features they hold: staff tune it per feature."""

    endpoints = effect_field(
        models.PositiveIntegerField(
            validators=[MaxValueValidator(50)],
            help_text=_("How many webhook endpoints a person may register."),
            db_comment="How many webhook endpoints a holder of the feature may register. Null leaves it as it is.",
            verbose_name=_("webhook endpoints"),
        ),
        baseline=5,
        combine=Combine.MAX,
    )

    class Meta(AbstractFeatureEffect.Meta):
        db_table = "notifications_webhook_limits"
        verbose_name = _("webhook limits")
        verbose_name_plural = _("webhook limits")
