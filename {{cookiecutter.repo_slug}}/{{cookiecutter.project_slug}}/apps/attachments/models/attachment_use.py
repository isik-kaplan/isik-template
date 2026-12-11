from django.utils.translation import gettext_lazy as _
from isik.django.apps.attachments import bases


class AttachmentUse(bases.AbstractAttachmentUse):
    class Meta(bases.AbstractAttachmentUse.Meta):
        db_table = "attachments_attachment_use"
        verbose_name = _("attachment use")
        verbose_name_plural = _("attachment uses")
