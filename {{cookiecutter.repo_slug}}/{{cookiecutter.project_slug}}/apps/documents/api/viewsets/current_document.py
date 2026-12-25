import json

from django.http import HttpResponse
from django.utils import translation
from django.utils.http import content_disposition_header
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from isik.django.apps.common.db.richtext.references import as_read
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.documents.api.legal_switch import WhileLegalDocumentsAreOn
from apps.documents.api.serializers.current_document import CurrentDocumentSerializer
from apps.documents.api.serializers.legal_document import LegalDocumentSerializer
from apps.documents.declarations import legal_document, legal_documents
from apps.documents.models.document import Document


LANGUAGE = OpenApiParameter("language", str, description="The language wanted; unset, the request's.")
AS = OpenApiParameter("as", str, enum=["md", "txt", "json"], description="md (the default), txt, or the editor's json.")
DOWNLOADS = {"md": ("text/markdown", "md"), "txt": ("text/plain", "txt"), "json": ("application/json", "json")}


class CurrentDocumentViewSet(WhileLegalDocumentsAreOn, viewsets.ViewSet):
    """The legal documents as anyone reads them: which there are, the version in force, and every published one to
    download. One no longer declared is not found, though its versions stay."""

    endpoint = "documents"
    lookup_field = "key"
    lookup_value_regex = r"[-a-z0-9]+"

    @staticmethod
    def _document(key):
        return Document.objects.filter(key=key).first() if legal_document(key) else None

    @extend_schema(parameters=[LANGUAGE], responses=LegalDocumentSerializer(many=True))
    def list(self, request):
        """Every declared document, in the order they are shown, whether or not anything is published yet."""
        with translation.override(request.query_params.get("language") or request.LANGUAGE_CODE):
            return Response(LegalDocumentSerializer(legal_documents(), many=True).data)

    def _text(self, version, request):
        text = version.text(request.query_params.get("language") or request.LANGUAGE_CODE)
        if text is None:
            raise NotFound()
        return text

    def _read(self, version, request, key):
        if version is None:
            raise NotFound()
        text = self._text(version, request)
        read = {
            "key": key,
            "label": version.label,
            "requires_reacceptance": version.requires_reacceptance,
            "effective_at": version.effective_at,
            "published_at": version.updated_at,
            "language": text.language,
            "markdown": text._meta.get_field("body").render_markdown(text, request.user),
        }
        return Response(CurrentDocumentSerializer(read).data)

    @extend_schema(parameters=[LANGUAGE], responses=CurrentDocumentSerializer)
    def retrieve(self, request, key):
        document = self._document(key)
        return self._read(document and document.current_version(), request, key)

    @extend_schema(parameters=[LANGUAGE], responses=CurrentDocumentSerializer)
    @action(detail=True, methods=["get"], url_path=r"versions/(?P<label>[^/]+)")
    def version(self, request, key, label):
        """One published version, whether or not it is in force, so a link to what somebody agreed to keeps working."""
        document = self._document(key)
        return self._read(document and document.published_versions().filter(label=label).first(), request, key)

    @extend_schema(parameters=[LANGUAGE, AS], responses={(200, "*/*"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"], url_path=r"versions/(?P<label>[^/]+)/download")
    def download(self, request, key, label):
        """A published version as a file, so what somebody agreed to can be kept."""
        version = self._document(key)
        version = version and version.published_versions().filter(label=label).first()
        if version is None:
            raise NotFound()
        text = self._text(version, request)
        kind = request.query_params.get("as", "md")
        if kind not in DOWNLOADS:
            raise NotFound()
        field = text._meta.get_field("body")
        # Each with its variables' values and what it names in place, the JSON as the full document with them.
        content = {
            "md": lambda: field.render_markdown(text, request.user),
            "txt": lambda: field.render_text(text, request.user),
            "json": lambda: json.dumps(
                as_read(field, field.render_json(text), field.resolved_references(text, request.user)), indent=2
            ),
        }[kind]
        media_type, extension = DOWNLOADS[kind]
        response = HttpResponse(content(), content_type=f"{media_type}; charset=utf-8")
        filename = f"{key}-v{version.label}-{text.language}.{extension}"
        response["Content-Disposition"] = content_disposition_header(True, filename)
        return response
