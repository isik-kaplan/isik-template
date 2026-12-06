from django.utils.translation import gettext_lazy as _
from isik.django.apps.attachments import bases
from isik.django.apps.common.db import track_events


# Its history says who uploaded a file: one stored once may show in several people's texts.
@track_events()
class Attachment(bases.AbstractAttachment):
    class Meta(bases.AbstractAttachment.Meta):
        db_table = "common_attachment"
        verbose_name = _("attachment")
        verbose_name_plural = _("attachments")
