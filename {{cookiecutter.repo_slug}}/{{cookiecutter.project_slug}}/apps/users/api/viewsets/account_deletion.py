from django.conf import settings
from drf_spectacular.utils import extend_schema
from isik.django.apps.accounts import deletion
{%- if cookiecutter.billing != "excluded" %}
from isik.django.apps.billing.operations import has_renewing_subscription
{%- endif %}
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.permissions import guarding
from isik.django.drf.viewsets import PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.users.api.permissions.self_deletion_on import SelfDeletionOn
from apps.users.api.serializers.account_deletion import AccountDeletionSerializer
from apps.users.api.serializers.deletion_scheduled import DeletionScheduledSerializer
from apps.users.models.user import User
from apps.users.site_decides import deletion_after, self_deletion


class AccountDeletionViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """The signed-in person deleting their own account, a superuser too, while ACCOUNTS__SELF_DELETION is on."""

    endpoint = "account"
    # Refused before the proof is asked for, so nobody proves who they are for nothing.
    permission_classes = [
        IsAuthenticated,
        guarding(SelfDeletionOn, actions=["request_deletion"], message=SelfDeletionOn.message),
    ]
    serializer_class = AccountDeletionSerializer
    # Only drf-spectacular reads it, for the model: every action acts on the signed-in person.
    queryset = User.objects.none()
    reauthentication_acts = {"request_deletion": None}
    idempotency_no_replay_actions = {
        "request_deletion": NoReplay(
            reason="asking ends the session that asked, so a retry is signed out before it is replayed"
        ),
    }

    @extend_schema(responses=AccountDeletionSerializer)
    @action(detail=False, methods=["get"])
    def deletion(self, request):
        """What deleting the account would do, how long there is to change one's mind, and whether one may ask."""
        after_days = deletion_after().days
        described = {
            "deletion_mode": settings.ACCOUNT_DELETION,
            "after_days": after_days,
            "self_deletion": self_deletion(),
            # Whatever BILLING__ENABLED says now: the store charges on until they cancel there.
            "store_subscription_renews": {% if cookiecutter.billing != "excluded" %}has_renewing_subscription(request.user){% else %}False{% endif %},
        }
        return Response(AccountDeletionSerializer(described).data)

    @extend_schema(request=None, responses={status.HTTP_202_ACCEPTED: DeletionScheduledSerializer})
    @deletion.mapping.post
    def request_deletion(self, request):
        """Signs the person out everywhere and revokes their tokens now; the account is deleted at `deletes_at`,
        unless they sign in before then."""
        deletes_at = deletion.request_deletion(request.user)
        return Response(DeletionScheduledSerializer({"deletes_at": deletes_at}).data, status=status.HTTP_202_ACCEPTED)
