from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import NoReplay
from isik.django.drf.viewsets import NoPrecondition
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet
from apps.invitations.api.permissions.may_issue_join_links import MayIssueJoinLinks
from apps.invitations.api.serializers.issued_public_invitation import IssuedPublicInvitationSerializer
from apps.invitations.api.serializers.picked_join_links import PickedJoinLinksSerializer
from apps.invitations.api.serializers.public_invitation import PublicInvitationSerializer
from apps.invitations.api.switch import WhileInvitationsAreOn
from apps.invitations.models import PublicInvitation
from apps.invitations.tokens import mint


class PublicInvitationViewSet(WhileInvitationsAreOn, ProvesWhoTheyAre, BaseModelViewSet):
    """Join links, newest first. Staff read; `invitations:issue:public_invitation` makes, changes and revokes them."""

    model = PublicInvitation
    endpoint = "join-links"
    serializer_class = PublicInvitationSerializer
    permission_classes = [MayIssueJoinLinks]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = {"is_revoked": ["exact"]}
    search_fields = ["label"]
    ordering_fields = ["created_at", "expires_at", "label"]
    ordering = ["-created_at"]
    # Revoking shuts out everybody still holding the link; making one grants nothing.
    reauthentication_acts = {"revoke": None, "revoke_many": None}
    precondition_exempt_actions = {
        "revoke_many": NoPrecondition(reason="revoking only shuts links, whatever changed in them since"),
    }
    # The answer carries the token, which an idempotency record would keep.
    idempotency_no_replay_actions = {"create": NoReplay(reason="its answer carries the link's token, kept nowhere")}

    def get_queryset(self):
        return super().get_queryset().select_related("issued_by").prefetch_related("redemptions")

    def _refuse_what_the_database_would(self, data, link=None):
        expires_at = data.get("expires_at")
        moved = link is None or expires_at != link.expires_at
        if moved and expires_at is not None and expires_at <= timezone.now():
            raise ValidationError({"expires_at": _("Set an expiry in the future; revoke the link to shut it now.")})
        # It publishes the issuer's name on a page anybody may open, so it is theirs to turn on.
        naming = data.get("names_issuer") and not (link and link.names_issuer)
        if naming and link is not None and link.issued_by_id != self.request.user.pk:
            raise ValidationError({"names_issuer": _("Only whoever made a link may put their name on it.")})

    @extend_schema(request=PublicInvitationSerializer, responses={201: IssuedPublicInvitationSerializer})
    def create(self, request, *args, **kwargs):
        """Makes a join link; it grants nothing but a way to sign up."""
        body = self.get_serializer(data=request.data)
        body.is_valid(raise_exception=True)
        self._refuse_what_the_database_would(body.validated_data)
        token, token_hash = mint()
        link = PublicInvitation.objects.create(
            token_hash=token_hash, token=token, issued_by=request.user, **body.validated_data
        )
        answer = IssuedPublicInvitationSerializer({"invitation": link, "token": token})
        return Response(answer.data, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        self._refuse_what_the_database_would(serializer.validated_data, serializer.instance)
        super().perform_update(serializer)

    def perform_destroy(self, link):
        if link.redemptions.exists():
            raise ValidationError(_("Somebody signed up through this link, so it is kept; revoke it instead."))
        super().perform_destroy(link)

    @extend_schema(request=None, responses=PublicInvitationSerializer)
    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        """Shuts the link for good; revoking a revoked one changes nothing."""
        link = self.get_object()
        if not link.is_revoked:
            link.is_revoked = True
            link.save()
        return Response(self.get_serializer(link).data)

    @extend_schema(
        operation_id="join_links_revoke_many",
        request=PickedJoinLinksSerializer,
        responses={status.HTTP_204_NO_CONTENT: None},
    )
    @action(detail=False, methods=["post"], url_path="revoke")
    def revoke_many(self, request):
        """Shuts the picked links for good; any already revoked or gone are left so."""
        asked = PickedJoinLinksSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        with transaction.atomic():
            for link in self.get_queryset().filter(pk__in=asked.validated_data["ids"]):
                link.is_revoked = True
                link.save()
        return Response(status=status.HTTP_204_NO_CONTENT)
