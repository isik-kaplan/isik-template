from django.utils.translation import gettext_lazy as _
from isik.django.apps.attachments import bases


class AttachmentMembership(bases.AbstractAttachmentMembership):
    class Meta(bases.AbstractAttachmentMembership.Meta):
        db_table = "attachments_attachment_membership"
        verbose_name = _("attachment membership")
        verbose_name_plural = _("attachment memberships")
