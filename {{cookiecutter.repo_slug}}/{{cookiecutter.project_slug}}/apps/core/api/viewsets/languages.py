from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.api.serializers.languages import LanguagesSerializer
from apps.users.site_decides import offered_languages


class LanguagesView(APIView):
    """The languages people may see and pick, for anybody: the clients' pickers and their language detection."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses=LanguagesSerializer)
    def get(self, request):
        return Response({"offered": offered_languages(), "default": settings.LANGUAGE_CODE})
