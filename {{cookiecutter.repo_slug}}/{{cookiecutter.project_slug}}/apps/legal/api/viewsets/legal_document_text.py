from django.utils.translation import gettext_lazy as _
from isik.django.apps.documents.choices import Status
from rest_framework.exceptions import ValidationError

from apps.common.api.viewsets import BaseModelViewSet
from apps.legal.api.permissions.may_manage_documents import MayManageDocuments
from apps.legal.api.serializers.legal_document_text import LegalDocumentTextSerializer
from apps.legal.models.legal_document_text import LegalDocumentText


class LegalDocumentTextViewSet(BaseModelViewSet):
    """Each version's text per language. Staff read; `legal:manage:document` writes a draft's."""

    model = LegalDocumentText
    endpoint = "legal-document-texts"
    serializer_class = LegalDocumentTextSerializer
    permission_classes = [MayManageDocuments]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["version", "language"]
    ordering = ["language"]

    def perform_destroy(self, text):
        if text.version.status != Status.DRAFT:
            raise ValidationError(_("A published version's texts can't change."))
        super().perform_destroy(text)
