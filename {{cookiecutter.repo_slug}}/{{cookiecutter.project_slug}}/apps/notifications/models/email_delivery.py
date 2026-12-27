from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.notifications import bases


class EmailDelivery(bases.AbstractEmailDelivery):
    returned_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name=_("returned at"),
        help_text=_("When the mail server said it couldn't be delivered, after taking it."),
        db_comment="When a mail server reported a sent email undeliverable; null while none has.",
    )

    class Meta(bases.AbstractEmailDelivery.Meta):
        db_table = "notifications_email_delivery"
        verbose_name = _("email delivery")
        verbose_name_plural = _("email deliveries")
