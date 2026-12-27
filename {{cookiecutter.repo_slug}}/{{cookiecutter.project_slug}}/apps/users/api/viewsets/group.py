from django.db import transaction
from drf_spectacular.utils import extend_schema
from isik.django.drf.permissions import guarding
from isik.django.drf.viewsets import NoPrecondition
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet
from apps.users.api.permissions.may_change_groups import MayChangeGroups
from apps.users.api.permissions.reads_every_account import ReadsEveryAccount
from apps.users.api.serializers.group import GroupSerializer
from apps.users.api.serializers.picked_groups import PickedGroupsSerializer
from apps.users.models.group import Group


class GroupViewSet(ProvesWhoTheyAre, BaseModelViewSet):
    """Named sets of permissions. Read by whoever reads every account, changed by whoever may grant."""

    model = Group
    endpoint = "groups"
    serializer_class = GroupSerializer
    permission_classes = [
        ReadsEveryAccount,
        guarding(MayChangeGroups, actions=["create", "partial_update", "destroy", "destroy_many"]),
    ]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # By id too, so a person's page names the groups they are in without listing every group.
    filterset_fields = {"id": ["in"]}
    search_fields = ["name"]
    ordering_fields = ["name", "created_at"]
    ordering = ["name"]
    reauthentication_acts = {"create": None, "partial_update": None, "destroy": None, "destroy_many": None}
    precondition_exempt_actions = {
        "destroy_many": NoPrecondition(reason="it deletes whole groups, whatever changed in them since"),
    }
    precondition_read_actions = ("retrieve",)

    def get_queryset(self):
        return super().get_queryset().prefetch_related("permissions")

    @extend_schema(request=PickedGroupsSerializer, responses={status.HTTP_204_NO_CONTENT: None})
    @action(detail=False, methods=["post"], url_path="delete")
    def destroy_many(self, request):
        """Deletes the picked groups, and with them their members' share of what they gave; any already gone are
        left so."""
        asked = PickedGroupsSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        with transaction.atomic():
            for group in self.get_queryset().filter(pk__in=asked.validated_data["ids"]):
                self.perform_destroy(group)
        return Response(status=status.HTTP_204_NO_CONTENT)
