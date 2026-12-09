from django_filters import CharFilter
from drf_spectacular.utils import extend_schema
from isik.django.apps.notifications.pipeline import RetryRefused, retry_delivery
from isik.django.drf.viewsets import NoPrecondition
from isik.django.drf.viewsets.registry import ViewSetRegistryExemption
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed, ValidationError
from rest_framework.response import Response

from apps.common.api.viewsets import BaseModelViewSet
{%- if cookiecutter.webhooks == "staff" %}
from apps.notifications.api.permissions.may_manage_endpoints import MayManageEndpoints
{%- else %}
from apps.notifications.api.permissions.staff_read_superusers_change import StaffReadSuperusersChange
{%- endif %}
from apps.notifications.api.serializers.staff_webhook_delivery import StaffWebhookDeliverySerializer
from apps.notifications.api.webhooks_switch import WhileWebhooksAreOn
from apps.notifications.models import Delivery


class StaffWebhookDeliveryViewSet(WhileWebhooksAreOn, BaseModelViewSet):
    """What every webhook endpoint was sent, newest first, each with its attempts, for staff. retry/ sends an
    abandoned one again."""

    model = Delivery
    endpoint = "staff-webhook-deliveries"
    exempt_from_registry = ViewSetRegistryExemption(
        reason="deliveries go out on every channel; this is staff's view of the webhook ones"
    )
    serializer_class = StaffWebhookDeliverySerializer
{%- if cookiecutter.webhooks == "staff" %}
    permission_classes = [MayManageEndpoints]
{%- else %}
    permission_classes = [StaffReadSuperusersChange]
{%- endif %}
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = {"state": ["exact"]}
    declared_filters = {"endpoint": CharFilter(field_name="webhook__endpoint_id")}
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]
    precondition_exempt_actions = {
        "retry": NoPrecondition(reason="only an abandoned delivery is retried, so its state is the guard"),
    }

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .filter(webhook__isnull=False)
            .select_related("notice__kind", "webhook")
            .prefetch_related("attempts")
        )

    @extend_schema(exclude=True)
    def create(self, request, *args, **kwargs):
        """Refused: a delivery is written by the notice it sends."""
        raise MethodNotAllowed(request.method)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    def retry(self, request, *args, **kwargs):
        """Sends a delivery that was given up on again. Refused, saying why, while its endpoint is parked or gone."""
        try:
            delivery = retry_delivery(self.get_object())
        except RetryRefused as refused:
            raise ValidationError({"detail": str(refused)}) from refused
        return Response(self.get_serializer(delivery).data)
