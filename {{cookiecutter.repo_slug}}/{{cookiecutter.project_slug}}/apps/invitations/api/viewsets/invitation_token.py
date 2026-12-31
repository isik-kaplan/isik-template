from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoIdempotencyKey
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.invitations.api.serializers.carried_invitation import CarriedInvitationSerializer
from apps.invitations.api.serializers.invitation_seen_by_holder import InvitationSeenByHolderSerializer
from apps.invitations.api.switch import WhileInvitationsAreOn
from apps.invitations.holder import GONE, as_seen_by_its_holder, inviter
from apps.invitations.lookup import SESSION_KEY, carried_by, find
from apps.invitations.models import DirectInvitation
from apps.invitations.services import decline_direct_invitation


class InvitationTokenViewSet(WhileInvitationsAreOn, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """An invitation as whoever holds its token sees it: what it carries, and saying yes or no. No sign-in."""

    endpoint = "invitation-tokens"
    permission_classes = [AllowAny]
    lookup_field = "token"
    lookup_value_regex = "[A-Za-z0-9_-]+"
    serializer_class = InvitationSeenByHolderSerializer
    queryset = DirectInvitation.objects.none()
    precondition_exempt_actions = {
        "claim": NoPrecondition(reason="the token is the whole credential, and it only marks the session"),
        "decline": NoPrecondition(reason="the token is the whole credential, and declining only goes one way"),
    }
    # Nobody is signed in to scope a key to, and a repeat changes nothing either way.
    idempotency_exempt_actions = {
        "claim": NoIdempotencyKey(reason="anonymous, and claiming again only marks the session again"),
        "decline": NoIdempotencyKey(reason="anonymous, and a repeat finds the invitation already declined"),
    }
    precondition_read_actions = ()

    def _open(self, token):
        invitation = find(token)
        if invitation is None:
            raise NotFound(GONE)
        return invitation

    def retrieve(self, request, token=None):
        """Who invited them, and on what terms."""
        return Response(InvitationSeenByHolderSerializer(as_seen_by_its_holder(self._open(token))).data)

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=["post"])
    def claim(self, request, token=None):
        """Carries the invitation into this session's signup, by password or provider."""
        self._open(token)
        if request.user.is_authenticated:
            raise PermissionDenied(_("You are signed in already. Sign out to accept an invitation."))
        request.session[SESSION_KEY] = token
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=["post"])
    def decline(self, request, token=None):
        """Says no without signing up. A join link asked nobody, so there is nothing to decline."""
        invitation = self._open(token)
        if not isinstance(invitation, DirectInvitation):
            raise NotFound(GONE)
        decline_direct_invitation(invitation)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(responses=CarriedInvitationSerializer)
    @action(detail=False, methods=["get"])
    def carried(self, request):
        """Whether this session's signup comes through an invitation. Not the gate: signup asks that itself."""
        invitation = carried_by(request)
        strict = isinstance(invitation, DirectInvitation) and invitation.strict_to_email
        payload = {
            "carried": invitation is not None,
            "email": invitation.email if strict else None,
            "invited_by": inviter(invitation) if strict else None,
        }
        return Response(CarriedInvitationSerializer(payload).data)
