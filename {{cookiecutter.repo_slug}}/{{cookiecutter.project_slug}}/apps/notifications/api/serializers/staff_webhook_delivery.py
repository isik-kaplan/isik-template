from isik.django.apps.notifications.drf import delivery_serializer
from rest_framework import serializers

from apps.notifications.models import Delivery, DeliveryAttempt


class StaffWebhookDeliverySerializer(delivery_serializer(Delivery, DeliveryAttempt)):
    """A webhook delivery as staff see it: the endpoint it went to, beside what isik shows its owner."""

    endpoint = serializers.CharField(source="webhook.endpoint_id", read_only=True)

    class Meta(delivery_serializer(Delivery, DeliveryAttempt).Meta):
        fields = [*delivery_serializer(Delivery, DeliveryAttempt).Meta.fields, "endpoint"]
        read_only_fields = fields
