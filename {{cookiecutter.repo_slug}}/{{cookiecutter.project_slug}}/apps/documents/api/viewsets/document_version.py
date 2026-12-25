from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from isik.django.apps.documents.choices import Status
from isik.django.apps.references.uses import holders_of, uses_of
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.common.api.viewsets import BaseModelViewSet
from apps.documents.api.legal_switch import WhileLegalDocumentsAreOn
from apps.documents.api.permissions.may_manage_documents import MayManageDocuments
from apps.documents.api.serializers.document_version import DocumentVersionSerializer
from apps.documents.api.serializers.naming_text import NamingTextSerializer
from apps.documents.api.serializers.next_label import NextLabelSerializer
from apps.documents.models.document import Document
from apps.documents.models.document_text import DocumentText
from apps.documents.models.document_version import DocumentVersion


@extend_schema_view(
    list=extend_schema(parameters=[OpenApiParameter("document", str, description="Only this document's, by its slug.")])
)
class DocumentVersionViewSet(WhileLegalDocumentsAreOn, BaseModelViewSet):
    """Every version of the legal documents, drafts included. Staff read; `documents:manage:legal` drafts,
    publishes and deletes drafts."""

    model = DocumentVersion
    endpoint = "document-versions"
    serializer_class = DocumentVersionSerializer
    permission_classes = [MayManageDocuments]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status"]
    ordering_fields = ["created_at"]
    # Newest first, so highest: a label sorts by its scheme, not as text, and drafts take labels in turn. By id, a
    # UUIDv7, as created_at is one transaction's clock for every row it writes.
    ordering = ["-id"]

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

    @extend_schema(responses=NamingTextSerializer(many=True))
    @action(detail=True, methods=["get"], url_path="named-in", pagination_class=None, filter_backends=[])
    def named_in(self, request, pk=None):
        """The legal texts naming this version's document, newest version first."""
        naming = [holder for _use, holder in holders_of(uses_of(self.get_object().document))]
        texts = DocumentText.objects.filter(pk__in=[each.pk for each in naming if isinstance(each, DocumentText)])
        texts = texts.select_related("version__document").order_by("-version_id", "language")
        return Response(NamingTextSerializer(texts, many=True).data)

    @extend_schema(
        parameters=[OpenApiParameter("document", str, required=True, description="The document, by its slug.")],
        responses=NextLabelSerializer,
    )
    @action(detail=False, methods=["get"], url_path="next-label", pagination_class=None)
    def next_label(self, request):
        """The label the document's next draft takes, or null where it has to be typed in."""
        key = request.query_params.get("document")
        if not key:
            raise ValidationError({"document": [_("Name the document.")]})
        # A document with no versions yet may have no row either: an unsaved one still says its scheme.
        scheme = (Document.objects.filter(key=key).first() or Document(key=key)).version_scheme()
        labels = DocumentVersion.objects.filter(document__key=key).values_list("label", flat=True)
        read = {"document": key, "next_label": scheme.next(list(labels))}
        return Response(NextLabelSerializer(read).data)
