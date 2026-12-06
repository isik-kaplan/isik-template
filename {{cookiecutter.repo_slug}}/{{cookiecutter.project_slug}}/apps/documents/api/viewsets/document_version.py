from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from isik.django.apps.documents.choices import Status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.common.api.viewsets import BaseModelViewSet
from apps.documents.api.permissions.may_manage_documents import MayManageDocuments
from apps.documents.api.serializers.document_version import DocumentVersionSerializer
from apps.documents.models.document_version import DocumentVersion


@extend_schema_view(
    list=extend_schema(parameters=[OpenApiParameter("document", str, description="Only this document's, by its slug.")])
)
class DocumentVersionViewSet(BaseModelViewSet):
    """Every version of the legal documents, drafts included. Staff read; `documents:manage:legal` drafts,
    publishes and deletes drafts."""

    model = DocumentVersion
    endpoint = "document-versions"
    serializer_class = DocumentVersionSerializer
    permission_classes = [MayManageDocuments]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status"]
    ordering_fields = ["number", "created_at"]
    ordering = ["-number"]

    def get_queryset(self):
        versions = super().get_queryset().select_related("document").prefetch_related("texts")
        document = self.request.query_params.get("document")
        return versions.filter(document__key=document) if document else versions

    def perform_destroy(self, version):
        if version.status != Status.DRAFT:
            raise ValidationError(_("A published version can't be deleted."))
        super().perform_destroy(version)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        """Publishes the draft: frozen from then on, and in force from its effective date."""
        version = self.get_object()
        if version.status != Status.DRAFT:
            raise ValidationError(_("It's published already."))
        if not version.texts.exists():
            raise ValidationError(_("A version with no text has nothing to publish."))
        version.publish()
        return Response(self.get_serializer(version).data)
