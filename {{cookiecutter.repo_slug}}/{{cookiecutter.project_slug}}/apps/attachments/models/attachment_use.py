from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.attachments import bases


class AttachmentUse(bases.AbstractAttachmentUse):
    class Meta(bases.AbstractAttachmentUse.Meta):
        db_table = "attachments_attachment_use"
        verbose_name = _("attachment use")
        verbose_name_plural = _("attachment uses")
        # isik's own name, attachments_attachmentuse_shown, is one past Django's 30 characters under this app.
        indexes = [models.Index(fields=["attachment"], name="attachments_use_shown")]
