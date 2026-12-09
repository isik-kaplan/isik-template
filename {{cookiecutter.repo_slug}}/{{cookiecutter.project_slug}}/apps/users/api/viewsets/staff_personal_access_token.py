from django.conf import settings
from drf_spectacular.utils import extend_schema
from isik.django.drf.viewsets import NoPrecondition
from isik.django.drf.viewsets.registry import ViewSetRegistryExemption
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet
from apps.tokens.models import PersonalAccessToken
from apps.users.api.permissions.may_revoke_tokens import MayRevokeTokens
from apps.users.api.serializers.picked_tokens import PickedTokensSerializer
from apps.users.api.serializers.staff_personal_access_token import StaffPersonalAccessTokenSerializer


class StaffPersonalAccessTokenViewSet(ProvesWhoTheyAre, BaseModelViewSet):
    """Everybody's personal access tokens, for staff, newest first; whoever manages accounts revokes one."""

    model = PersonalAccessToken
    endpoint = "staff-personal-access-tokens"
    exempt_from_registry = ViewSetRegistryExemption(
        reason="the owners' own viewset is the tokens' endpoint; this is staff's view of all of them"
    )
    serializer_class = StaffPersonalAccessTokenSerializer
    permission_classes = [MayRevokeTokens]
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = {"user": ["exact"]}
    search_fields = ["name", "user__email"]
    ordering_fields = ["created_at", "expires_at", "last_used_at"]
    ordering = ["-created_at"]
    reauthentication_acts = {"destroy": None, "revoke": None}
    # Every use stamps last_used_at, so a version-checked revoke would fail on a token in use.
    precondition_exempt_actions = {
        "destroy": NoPrecondition(reason="revoking a token only takes access away, however it was used since"),
        "revoke": NoPrecondition(reason="revoking tokens only takes access away, however they were used since"),
    }

    def initial(self, request, *args, **kwargs):
        if not settings.PERSONAL_ACCESS_TOKENS_ENABLED:
            raise NotFound()
        super().initial(request, *args, **kwargs)

    def get_queryset(self):
        return super().get_queryset().select_related("user").prefetch_related("scopes")

    @extend_schema(request=PickedTokensSerializer, responses={204: None})
    @action(detail=False, methods=["post"])
    def revoke(self, request):
        """Revokes the picked tokens at once; any already gone are left so."""
        asked = PickedTokensSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        for token in self.get_queryset().filter(pk__in=asked.validated_data["ids"]):
            self.perform_destroy(token)
        return Response(status=status.HTTP_204_NO_CONTENT)
