from apps.common.api.viewsets import BaseModelViewSet
from apps.notifications.api.serializers.notice_kind_policy import NoticeKindPolicySerializer
from apps.notifications.models import NoticeKindPolicy
from apps.users.api.permissions.staff_only import StaffOnly


class NoticeKindPolicyViewSet(BaseModelViewSet):
    """Every notification kind and its channel policies, for staff. Read only: the kinds are declared in code."""

    model = NoticeKindPolicy
    endpoint = "notice-kind-policies"
    serializer_class = NoticeKindPolicySerializer
    permission_classes = [StaffOnly]
    http_method_names = ["get", "head", "options"]
    ordering = ["name"]
    pagination_class = None
