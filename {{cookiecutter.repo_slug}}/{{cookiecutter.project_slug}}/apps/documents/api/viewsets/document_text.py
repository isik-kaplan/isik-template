from django.utils.translation import gettext_lazy as _
from isik.django.apps.documents.choices import Status
from rest_framework.exceptions import ValidationError

from apps.common.api.viewsets import BaseModelViewSet
from apps.documents.api.legal_switch import WhileLegalDocumentsAreOn
from apps.documents.api.permissions.may_manage_documents import MayManageDocuments
from apps.documents.api.serializers.document_text import DocumentTextSerializer
from apps.documents.models.document_text import DocumentText


class DocumentTextViewSet(WhileLegalDocumentsAreOn, BaseModelViewSet):
    """Each version's text per language. Staff read; `documents:manage:legal` writes a draft's."""

    model = DocumentText
    endpoint = "document-texts"
    serializer_class = DocumentTextSerializer
    permission_classes = [MayManageDocuments]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["version", "language"]
    ordering = ["language"]

    def get_queryset(self):
        return super().get_queryset().select_related("version__document")

    def perform_destroy(self, text):
        if text.version.status != Status.DRAFT:
            raise ValidationError(_("A published version's texts can't change."))
        super().perform_destroy(text)
