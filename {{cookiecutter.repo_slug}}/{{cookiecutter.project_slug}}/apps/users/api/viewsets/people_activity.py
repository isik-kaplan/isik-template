from django.db import transaction
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.users.api.permissions.may_manage_users import MayManageUsers
from apps.users.api.serializers.managed_user import ManagedUserSerializer
from apps.users.api.serializers.people_activity import PeopleActivitySerializer
from apps.users.models.user import User


class PeopleActivityViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Several people let sign in, or stopped from it, at once - each changed as one PATCH of theirs would be."""

    endpoint = "people-activity"
    permission_classes = [IsAuthenticated, MayManageUsers]
    serializer_class = ManagedUserSerializer
    queryset = User.objects.all()
    reauthentication_acts = {"set_active": None}
    idempotency_no_replay_actions = {
        "set_active": NoReplay(reason="its answer is every picked person read again, so a retry reads them afresh"),
    }
    precondition_exempt_actions = {
        "set_active": NoPrecondition(reason="it sets one field on several rows to one value, whatever else changed"),
    }

    @extend_schema(request=PeopleActivitySerializer, responses=ManagedUserSerializer(many=True))
    @action(detail=False, methods=["post"], url_path="set-active", pagination_class=None)
    def set_active(self, request):
        """Lets the picked people sign in, or stops them: every one or, refusing one, none."""
        asked = PeopleActivitySerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        changed = []
        with transaction.atomic():
            people = User.objects.filter(pk__in=asked.validated_data["ids"]).select_for_update(of=("self",))
            for person in people:
                serializer = self.get_serializer(
                    person, data={"is_active": asked.validated_data["is_active"]}, partial=True
                )
                serializer.is_valid(raise_exception=True)
                serializer.save()
                changed.append(serializer.data)
        return Response(changed)
