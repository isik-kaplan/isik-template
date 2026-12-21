from functools import cache

from django.conf import settings
from django.utils.cache import patch_cache_control, patch_vary_headers
from django.utils.translation import get_language
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from isik.changelog import shown_notes
from rest_framework import viewsets
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.core.api.serializers.release_notes import ReleaseNotesSerializer


# The files ship in the image and change only with a deploy.
CACHE_SECONDS = 300


class ReleaseNotesViewSet(viewsets.ViewSet):
    """What each release brings, newest first, for anybody: the website's and the app's What's new."""

    endpoint = "release-notes"
    permission_classes = [AllowAny]
    authentication_classes = []

    @staticmethod
    @cache
    def releases(language):
        """The notes in `language` where they are translated, in English otherwise."""
        notes = settings.BASE_DIR / "RELEASE_NOTES"
        translated = notes / f"{language}.md"
        return shown_notes((translated if translated.exists() else notes / "en.md").read_text())

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "language", OpenApiTypes.STR, description="The notes' language; the request's own when left out."
            )
        ],
        responses=ReleaseNotesSerializer(many=True),
    )
    def list(self, request):
        language = request.query_params.get("language") or get_language()
        # Only a language the project speaks names a file: anything else would read the disk by request.
        known = {code for code, _ in settings.LANGUAGES}
        response = Response(self.releases(language if language in known else settings.LANGUAGE_CODE))
        patch_cache_control(response, public=True, max_age=CACHE_SECONDS)
        patch_vary_headers(response, ["Accept-Language"])
        return response
