from django.utils.translation import gettext_lazy as _
from isik.django.apps.attachments import bases
from isik.django.apps.common.db import track_events


# Its history says who uploaded, renamed or moved a file; the database moves unused_since as uses come and go.
@track_events(exclude=bases.AbstractAttachment.BOOKKEEPING_FIELDS)
class Attachment(bases.AbstractAttachment):
    class Meta(bases.AbstractAttachment.Meta):
        db_table = "attachments_attachment"
        verbose_name = _("attachment")
        verbose_name_plural = _("attachments")
