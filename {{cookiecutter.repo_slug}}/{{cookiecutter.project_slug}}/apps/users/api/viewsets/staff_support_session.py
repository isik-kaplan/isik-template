from isik.django.drf.viewsets import HistoryMixin

from apps.common.api.viewsets import BaseModelViewSet
from apps.impersonation.models.support_session import SupportSession
from apps.users.api.permissions.staff_only import StaffOnly
from apps.users.api.serializers.staff_support_session import StaffSupportSessionSerializer


class StaffSupportSessionViewSet(HistoryMixin, BaseModelViewSet):
    """Every time support signed in as somebody, newest first, for staff to review, with what changed on each. Read
    only."""

    model = SupportSession
    endpoint = "support-sessions"
    serializer_class = StaffSupportSessionSerializer
    permission_classes = [StaffOnly]
    http_method_names = ["get", "head", "options"]
    filterset_fields = {"user": ["exact"], "impersonator": ["exact"]}
    ordering = ["-created_at"]

    def get_queryset(self):
        return super().get_queryset().select_related("user")
