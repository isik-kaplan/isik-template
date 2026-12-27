from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import guarding

from apps.common.api.viewsets import BaseModelViewSet
from apps.users.api.permissions.may_manage_users import MayManageUsers
from apps.users.api.permissions.reads_every_account import ReadsEveryAccount
from apps.users.api.serializers.label import LabelSerializer
from apps.users.models.label import Label


class LabelViewSet(BaseModelViewSet):
    """The labels there are to put on accounts. Read by whoever reads every account, changed by whoever manages them."""

    model = Label
    endpoint = "labels"
    serializer_class = LabelSerializer
    permission_classes = [
        ReadsEveryAccount,
        guarding(
            MayManageUsers, actions=["create", "partial_update", "destroy"], message=_("You cannot change labels.")
        ),
    ]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    search_fields = ["name", "slug"]
    ordering_fields = ["name", "created_at"]
    ordering = ["name"]
    precondition_read_actions = ("retrieve",)
