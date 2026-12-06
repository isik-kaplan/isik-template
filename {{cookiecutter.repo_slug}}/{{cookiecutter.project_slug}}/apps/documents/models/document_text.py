from django.utils.translation import gettext_lazy as _
from isik.django.apps.documents import bases


class DocumentText(bases.AbstractDocumentText):
    class Meta(bases.AbstractDocumentText.Meta):
        db_table = "legal_document_text"
        verbose_name = _("document text")
        verbose_name_plural = _("document texts")
