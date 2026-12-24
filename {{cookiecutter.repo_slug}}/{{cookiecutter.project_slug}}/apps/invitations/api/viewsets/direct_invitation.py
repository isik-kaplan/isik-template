from django.db import transaction
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import NoReplay
from isik.django.apps.permissions.rows import rows_named
from isik.django.drf.viewsets import NoPrecondition
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet
from apps.common.email import mail_goes_to_the_console
from apps.invitations.api.permissions.may_issue_invitations import MayIssueInvitations
from apps.invitations.api.serializers.direct_invitation import DirectInvitationSerializer
from apps.invitations.api.serializers.issue_direct_invitation import IssueDirectInvitationSerializer
from apps.invitations.api.serializers.issued_direct_invitation import IssuedDirectInvitationSerializer
from apps.invitations.api.serializers.picked_invitations import PickedInvitationsSerializer
from apps.invitations.api.switch import WhileInvitationsAreOn
from apps.invitations.mail import invitation_url, send_direct_invitation
from apps.invitations.models import DirectInvitation
from apps.invitations.services import InvitationError, issue_direct_invitation
from apps.users.names import label


LINK_SAID_ONCE = {"create": NoReplay(reason="its answer carries the invitation's link, which is kept nowhere")}


class DirectInvitationViewSet(WhileInvitationsAreOn, ProvesWhoTheyAre, BaseModelViewSet):
    """People invited by email, newest first. Staff read; `invitations:issue:invitation` invites and withdraws."""

    model = DirectInvitation
    endpoint = "invitations"
    serializer_class = DirectInvitationSerializer
    permission_classes = [MayIssueInvitations]
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = {"status": ["exact"], "email": ["iexact"]}
    search_fields = ["email"]
    ordering_fields = ["created_at", "expires_at", "email", "status"]
    ordering = ["-created_at"]
    # It may make somebody staff or more.
    reauthentication_acts = {"create": None}
    precondition_exempt_actions = {
        "withdraw": NoPrecondition(reason="a pending invitation is withdrawn whole, whatever changed in it since"),
    }

    def initial(self, request, *args, **kwargs):
        if mail_goes_to_the_console():
            self.idempotency_no_replay_actions = LINK_SAID_ONCE
        super().initial(request, *args, **kwargs)

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .select_related("issued_by", "accepted_by")
            .prefetch_related("grants_permissions", "grants_groups")
        )

    @extend_schema(request=IssueDirectInvitationSerializer, responses={201: IssuedDirectInvitationSerializer})
    def create(self, request, *args, **kwargs):
        """Invites somebody by email, with what they may do once in. The link goes to them alone, or is
        answered once while mail goes to the console."""
        body = IssueDirectInvitationSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        try:
            invitation, token = issue_direct_invitation(
                email=data["email"],
                issued_by=request.user,
                is_staff=data["grants_is_staff"],
                is_superuser=data["grants_is_superuser"],
                permissions=list(rows_named(data["grants_permissions"])),
                groups=data["grants_groups"],
                expires_at=data["expires_at"],
                strict_to_email=data["strict_to_email"],
            )
        except InvitationError as error:
            raise ValidationError({"email": str(error)}) from error
        send_direct_invitation(invitation, token=token, invited_by=label(request.user))
        if not mail_goes_to_the_console():
            return Response(self.get_serializer(invitation).data, status=status.HTTP_201_CREATED)
        invitation.link = invitation_url(token)
        answer = IssuedDirectInvitationSerializer(invitation, context=self.get_serializer_context())
        return Response(answer.data, status=status.HTTP_201_CREATED)

    def perform_destroy(self, invitation):
        if invitation.status != DirectInvitation.Status.PENDING:
            raise ValidationError(_("An answered invitation is kept; only a pending one can be withdrawn."))
        super().perform_destroy(invitation)

    @extend_schema(request=PickedInvitationsSerializer, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=False, methods=["post"])
    def withdraw(self, request):
        """Withdraws the picked invitations as withdrawing each would: every one or, refusing one, none. Any
        already gone are left so."""
        asked = PickedInvitationsSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        with transaction.atomic():
            for invitation in self.get_queryset().filter(pk__in=asked.validated_data["ids"]):
                self.perform_destroy(invitation)
        return Response(status=status.HTTP_204_NO_CONTENT)
