from django.db import transaction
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
from apps.users.api.serializers.picked_people import PickedPeopleSerializer
from apps.users.models.user import User


class StaffAccountDeletionViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Whoever may delete accounts deleting somebody else's, at once, erased or anonymized as ACCOUNTS__DELETION
    says."""

    endpoint = "users-account"
    permission_classes = [MayDeleteUsers]
    # Only drf-spectacular reads it, for the model.
    serializer_class = ManagedUserSerializer
    queryset = User.objects.all()
    reauthentication_acts = {"delete_account": None, "delete_accounts": None}
    idempotency_no_replay_actions = {
        "delete_account": NoReplay(reason="the account is gone or a tombstone, so a retry finds nothing to delete"),
        "delete_accounts": NoReplay(reason="the accounts are gone or tombstones, so a retry finds nothing to delete"),
    }
    precondition_exempt_actions = {
        "delete_account": NoPrecondition(reason="it deletes the whole account, whatever changed in it since"),
        "delete_accounts": NoPrecondition(reason="it deletes whole accounts, whatever changed in them since"),
    }

    def refuse_before_proving(self, request):
        if self.action == "delete_accounts":
            asked = PickedPeopleSerializer(data=request.data)
            # A malformed ask is the action's to answer, as a 400 naming the field.
            people = User.objects.filter(pk__in=asked.validated_data["ids"]) if asked.is_valid() else []
        else:
            people = [self.get_object()]
        return next((refusal for person in people if (refusal := self.refusal(person, request.user))), None)

    @staticmethod
    def refusal(person, user):
        if person.pk == user.pk:
            return _("You delete your own account from your profile.")
        if person.is_superuser and not user.is_superuser:
            return _("Only a superuser deletes a superuser's account.")
        return None

    @extend_schema(request=None, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=True, methods=["delete"], url_path="account")
    def delete_account(self, request, pk=None):
        """Deletes this person's account now, with no grace period, and revokes their tokens. Their history goes
        with it when accounts are erased; anonymized, the tombstone's history names who deleted it."""
        delete_by_staff(self.get_object(), staff=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=PickedPeopleSerializer, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=False, methods=["post"], url_path="delete-accounts")
    def delete_accounts(self, request):
        """Deletes the picked people's accounts as deleting each would: every one or, refusing one, none. Anybody
        already gone is left so."""
        asked = PickedPeopleSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        with transaction.atomic():
            for person in User.objects.filter(pk__in=asked.validated_data["ids"]).select_for_update(of=("self",)):
                delete_by_staff(person, staff=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
