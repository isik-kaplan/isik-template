from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.permissions import guarding
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.logging import EMAIL_TRIED_AGAIN, audit
from apps.users.api.permissions.may_manage_users import MayManageUsers
from apps.users.models.user import User
from apps.users.refused_addresses import forget


AGAIN = NoReplay(reason="writing to an address again twice is writing to it again")
UNVERSIONED = NoPrecondition(reason="it is about what mail servers said, which no version of the account covers")


class RefusedEmailViewSet(IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Writing again to an address mail came back from, for whoever says it is right: the person, or whoever manages
    accounts. Refused again, it is skipped again."""

    endpoint = "users-refused-email"
    permission_classes = [
        IsAuthenticated,
        guarding(MayManageUsers, actions=["try_again"]),
    ]
    queryset = User.objects.all()
    idempotency_no_replay_actions = {"try_mine_again": AGAIN, "try_again": AGAIN}
    precondition_exempt_actions = {"try_mine_again": UNVERSIONED, "try_again": UNVERSIONED}

    def _forget(self, person):
        forget(person.email)
        audit(EMAIL_TRIED_AGAIN, user=str(person.pk), by=str(self.request.user.pk))
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=None, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=False, methods=["delete"], url_path="me/refused-email")
    def try_mine_again(self, request):
        """The signed-in person says their address is right."""
        return self._forget(request.user)

    @extend_schema(request=None, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=True, methods=["delete"], url_path="refused-email")
    def try_again(self, request, pk=None):
        """Whoever manages accounts says this person's is."""
        return self._forget(self.get_object())
