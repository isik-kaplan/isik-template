import json

from django.http import HttpResponse
from django.utils.http import content_disposition_header
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.legal.api.serializers.current_legal_document import CurrentLegalDocumentSerializer
from apps.legal.models.legal_document import LegalDocument


LANGUAGE = OpenApiParameter("language", str, description="The language wanted; unset, the request's.")
AS = OpenApiParameter("as", str, enum=["md", "txt", "json"], description="md (the default), txt, or the editor's json.")
DOWNLOADS = {"md": ("text/markdown", "md"), "txt": ("text/plain", "txt"), "json": ("application/json", "json")}


class CurrentLegalDocumentViewSet(viewsets.ViewSet):
    """The legal documents as anyone reads them: the version in force, and every published one to download."""

    endpoint = "legal-documents"
    lookup_field = "key"
    lookup_value_regex = r"[-a-z0-9]+"

    def _text(self, version, request):
        text = version.text(request.query_params.get("language") or request.LANGUAGE_CODE)
        if text is None:
            raise NotFound()
        return text

    @extend_schema(parameters=[LANGUAGE], responses=CurrentLegalDocumentSerializer)
    def retrieve(self, request, key):
        document = LegalDocument.objects.filter(key=key).first()
        version = document and document.current_version()
        if version is None:
            raise NotFound()
        text = self._text(version, request)
        current = {
            "key": key,
            "number": version.number,
            "effective_at": version.effective_at,
            "published_at": version.updated_at,
            "language": text.language,
            "markdown": text._meta.get_field("body").to_markdown(text.body),
        }
        return Response(CurrentLegalDocumentSerializer(current).data)

    @extend_schema(parameters=[LANGUAGE, AS], responses={(200, "*/*"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"], url_path=r"versions/(?P<number>\d+)/download")
    def download(self, request, key, number):
        """A published version as a file, so what somebody agreed to can be kept."""
        version = LegalDocument.objects.filter(key=key).first()
        version = version and version.published_versions().filter(number=number).first()
        if version is None:
            raise NotFound()
        text = self._text(version, request)
        kind = request.query_params.get("as", "md")
        if kind not in DOWNLOADS:
            raise NotFound()
        field = text._meta.get_field("body")
        content = {"md": field.to_markdown, "txt": field.to_text, "json": lambda body: json.dumps(body, indent=2)}[kind]
        media_type, extension = DOWNLOADS[kind]
        response = HttpResponse(content(text.body), content_type=f"{media_type}; charset=utf-8")
        filename = f"{key}-v{version.number}-{text.language}.{extension}"
        response["Content-Disposition"] = content_disposition_header(True, filename)
        return response
