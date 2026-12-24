from django.utils import translation
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from rest_framework import viewsets
{%- if cookiecutter.impersonation != "excluded" %}
from rest_framework.exceptions import PermissionDenied
{%- endif %}
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.documents.agreements import agree, still_to_agree
from apps.documents.api.legal_switch import WhileLegalDocumentsAreOn
from apps.documents.api.serializers.document_agreement import DocumentAgreementSerializer
from apps.documents.api.serializers.document_to_agree import DocumentToAgreeSerializer
from apps.documents.models.acceptance import Acceptance
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import REFUSED_CODE, REFUSED_MESSAGE, impersonator_pk
{%- endif %}


class DocumentAgreementViewSet(WhileLegalDocumentsAreOn, IdempotencyMixin, viewsets.GenericViewSet):
    """The legal documents the signed-in person still has to agree to before going on, and their answer. Asking is
    up to the web and the app: no other request is refused meanwhile."""

    endpoint = "document-agreements"
    permission_classes = [IsAuthenticated]
    idempotency_no_replay_actions = {"create": NoReplay(reason="agreeing to the same text again records nothing more")}
    serializer_class = DocumentAgreementSerializer
    # Only drf-spectacular reads it, for the model.
    queryset = Acceptance.objects.none()
    pagination_class = None
    filter_backends = []

    def _waiting(self, request):
        return Response(
            DocumentToAgreeSerializer(still_to_agree(request.user, translation.get_language()), many=True).data
        )

    @extend_schema(responses=DocumentToAgreeSerializer(many=True))
    def list(self, request):
        """In the order the documents are shown; empty when there is nothing to ask.
{%- if cookiecutter.impersonation != "excluded" %} Support signed in as somebody is
        never asked, as they can't answer for them.
{%- endif %}"""
{%- if cookiecutter.impersonation != "excluded" %}
        if impersonator_pk(request) is not None:
            return Response([])
{%- endif %}
        return self._waiting(request)

    @extend_schema(request=DocumentAgreementSerializer, responses={200: DocumentToAgreeSerializer(many=True)})
    def create(self, request):
        """Agrees to the texts given, all or none, and answers with what is left. One whose version is not in force
        is refused with 409 `not_in_force`: ask for the list again."""
{%- if cookiecutter.impersonation != "excluded" %}
        if impersonator_pk(request) is not None:
            raise PermissionDenied(REFUSED_MESSAGE, code=REFUSED_CODE)
{%- endif %}
        agreed = DocumentAgreementSerializer(data=request.data)
        agreed.is_valid(raise_exception=True)
        agree(request.user, agreed.validated_data["texts"])
        return self._waiting(request)
