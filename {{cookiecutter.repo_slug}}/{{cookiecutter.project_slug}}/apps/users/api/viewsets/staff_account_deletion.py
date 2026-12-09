from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.users.account_deletion import delete_by_staff
from apps.users.api.permissions.may_delete_users import MayDeleteUsers
from apps.users.api.serializers.managed_user import ManagedUserSerializer
from apps.users.models.user import User


class StaffAccountDeletionViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Whoever may delete accounts deleting somebody else's, at once, erased or anonymized as ACCOUNTS__DELETION
    says."""

    endpoint = "users-account"
    permission_classes = [MayDeleteUsers]
    # Only drf-spectacular reads it, for the model.
    serializer_class = ManagedUserSerializer
    queryset = User.objects.all()
    reauthentication_acts = {"delete_account": None}
    idempotency_no_replay_actions = {
        "delete_account": NoReplay(reason="the account is gone or a tombstone, so a retry finds nothing to delete"),
    }
    precondition_exempt_actions = {
        "delete_account": NoPrecondition(reason="it deletes the whole account, whatever changed in it since"),
    }

    def refuse_before_proving(self, request):
        person = self.get_object()
        if person.pk == request.user.pk:
            return _("You delete your own account from your profile.")
        if person.is_superuser and not request.user.is_superuser:
            return _("Only a superuser deletes a superuser's account.")
        return None

    @extend_schema(request=None, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=True, methods=["delete"], url_path="account")
    def delete_account(self, request, pk=None):
        """Deletes this person's account now, with no grace period, and revokes their tokens. Their history goes
        with it when accounts are erased; anonymized, the tombstone's history names who deleted it."""
        delete_by_staff(self.get_object(), staff=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
