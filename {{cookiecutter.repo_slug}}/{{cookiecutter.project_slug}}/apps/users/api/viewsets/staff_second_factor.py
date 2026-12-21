from django.db import transaction
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.users.api.permissions.may_manage_users import MayManageUsers
from apps.users.api.serializers.picked_people import PickedPeopleSerializer
from apps.users.api.serializers.second_factor import SecondFactorSerializer
from apps.users.models.user import User
from apps.users.second_factor import reset_second_factor
from apps.users.second_factor_requirement import requirement


class StaffSecondFactorViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Somebody's second factor as whoever manages accounts sees it, and resetting it, for a person who lost theirs."""

    endpoint = "users-second-factor"
    permission_classes = [MayManageUsers]
    serializer_class = SecondFactorSerializer
    queryset = User.objects.all()
    reauthentication_acts = {"reset": None, "reset_many": None}
    idempotency_no_replay_actions = {
        "reset": NoReplay(reason="resetting again finds no factor left, so a retry ends where the first did"),
        "reset_many": NoReplay(reason="resetting again finds no factor left, so a retry ends where the first did"),
    }
    precondition_exempt_actions = {
        "reset": NoPrecondition(reason="it deletes their factors, which no version of their account covers"),
        "reset_many": NoPrecondition(reason="it deletes their factors, which no version of their accounts covers"),
    }

    def refuse_before_proving(self, request):
        if self.action == "reset_many":
            asked = PickedPeopleSerializer(data=request.data)
            # A malformed ask is the action's to answer, as a 400 naming the field.
            people = User.objects.filter(pk__in=asked.validated_data["ids"]) if asked.is_valid() else []
        else:
            people = [self.get_object()]
        return next((refusal for person in people if (refusal := self.refusal(person, request.user))), None)

    @staticmethod
    def refusal(person, user):
        if person.pk == user.pk:
            return _("Somebody else resets your two-factor authentication.")
        if person.is_superuser and not user.is_superuser:
            return _("Only a superuser resets a superuser's two-factor authentication.")
        return None

    @extend_schema(responses=SecondFactorSerializer)
    @action(detail=True, methods=["get"], url_path="second-factor")
    def second_factor(self, request, pk=None):
        """Whether this person must have a second factor, from when, and whether they have one."""
        return Response(SecondFactorSerializer(requirement(self.get_object())).data)

    @extend_schema(request=None, responses=SecondFactorSerializer)
    @second_factor.mapping.delete
    def reset(self, request, pk=None):
        """Deletes every second factor and recovery code this person has, so they set two-factor up again. They
        are told, whatever they chose to hear about."""
        person = self.get_object()
        reset_second_factor(person, staff=request.user)
        return Response(SecondFactorSerializer(requirement(person)).data)

    @extend_schema(request=PickedPeopleSerializer, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=False, methods=["post"], url_path="reset-second-factors")
    def reset_many(self, request):
        """Resets the picked people's second factors as resetting each would: every one or, refusing one, none."""
        asked = PickedPeopleSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        with transaction.atomic():
            for person in User.objects.filter(pk__in=asked.validated_data["ids"]).select_for_update(of=("self",)):
                reset_second_factor(person, staff=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
