from django.conf import settings
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.users import impersonation
from apps.users.api.permissions.impersonation_on import ImpersonationOn
from apps.users.api.permissions.may_impersonate import MayImpersonate
from apps.users.api.serializers.impersonation_start import StartSerializer
from apps.users.api.serializers.impersonation_stopped import StoppedSerializer
from apps.users.models.user import User


class ImpersonationViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Support signing in as somebody, keeping who they are, and back. The person is told, and every change made
    meanwhile names the staff member in the history."""

    endpoint = "impersonation"
    serializer_class = StartSerializer
    # Only drf-spectacular reads it, for the model.
    queryset = User.objects.none()
    reauthentication_acts = {"create": None}
    precondition_exempt_actions = {
        "create": NoPrecondition(reason="it changes whom the session is signed in as, not the person's row"),
        "stop": NoPrecondition(reason="it changes whom the session is signed in as, and no row"),
    }
    # Each changes the session that sent it, so a retry comes from a different session than the one replayed to.
    idempotency_no_replay_actions = {
        "create": NoReplay(reason="it signs the session in as somebody else, so a retry is already them"),
        "stop": NoReplay(reason="it signs the session back in as the staff member, so a retry is already them"),
    }

    def get_permissions(self):
        return [ImpersonationOn(), MayImpersonate()] if self.action == "create" else [IsAuthenticated()]

    def _target(self, request):
        serializer = StartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return get_object_or_404(User, pk=serializer.validated_data["user"])

    def refuse_before_proving(self, request):
        # Whom they may not sign in as is knowable without a proof, so it costs none.
        return impersonation.refusal(request.user, self._target(request))

    @extend_schema(request=StartSerializer, responses={status.HTTP_204_NO_CONTENT: None})
    def create(self, request):
        """Sign in as this person, for support. Asks for proof that it is you first."""
        impersonation.start(request, self._target(request))
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.set_cookie(
            impersonation.HINT_COOKIE,
            "1",
            domain=settings.SESSION_COOKIE_DOMAIN,
            secure=settings.SESSION_COOKIE_SECURE,
            samesite="Lax",
        )
        return response

    @extend_schema(request=None, responses={status.HTTP_200_OK: StoppedSerializer})
    @action(detail=False, methods=["delete"], url_path="current")
    def stop(self, request):
        """Stop being signed in as somebody, and be yourself again. 404 when you weren't."""
        target = impersonation.stop(request)
        if target is None:
            response = Response(status=status.HTTP_404_NOT_FOUND)
        else:
            response = Response(StoppedSerializer({"user": target.pk}).data)
        response.delete_cookie(impersonation.HINT_COOKIE, domain=settings.SESSION_COOKIE_DOMAIN)
        return response
