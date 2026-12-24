from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from oauth2_provider.models import get_application_model
from rest_framework import viewsets
from rest_framework.response import Response

from apps.oauth_provider.api.permissions.may_answer_consent import MayAnswerConsent
from apps.oauth_provider.api.serializers.consent_application import ConsentApplicationSerializer


Application = get_application_model()

CLIENT_ID = OpenApiParameter(
    "client_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="What the application presents to sign people in.",
)


class ConsentApplicationViewSet(viewsets.ViewSet):
    """Who is asking, by client_id: a consent page's own address could claim any name."""

    permission_classes = [MayAnswerConsent]
    lookup_field = "client_id"
    lookup_value_regex = "[^/]+"

    @extend_schema(parameters=[CLIENT_ID], responses=ConsentApplicationSerializer)
    def retrieve(self, request, client_id=None):
        # Postgres refuses to compare a NUL byte at all, and no client_id holds one.
        if "\x00" in client_id:
            raise Http404
        application = get_object_or_404(
            Application,
            client_id=client_id,
            approval=Application.Approval.APPROVED,
            authorization_grant_type=Application.GRANT_AUTHORIZATION_CODE,
        )
        return Response(ConsentApplicationSerializer(application).data)
