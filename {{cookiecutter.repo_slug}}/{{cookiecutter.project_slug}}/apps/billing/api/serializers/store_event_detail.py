from drf_spectacular.utils import extend_schema_field
from isik.django.drf.serializers.registry import SerializerRegistryExemption
from rest_framework import serializers

from apps.billing.api.serializers.store_event import StoreEventSerializer
from apps.billing.redaction import without_secrets


class StoreEventDetailSerializer(StoreEventSerializer):
    """One event in full: how handling it went, and what the store sent."""

    exempt_from_registry = SerializerRegistryExemption(
        reason="the detail of an event StoreEventSerializer already registers for lists"
    )

    payload = serializers.SerializerMethodField(help_text="What the store sent, its secrets left out.")

    class Meta(StoreEventSerializer.Meta):
        fields = [
            *StoreEventSerializer.Meta.fields,
            "event_id",
            "attempt_count",
            "next_attempt_at",
            "processed_at",
            "last_error",
            "payload",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.JSONField())
    def get_payload(self, event):
        return without_secrets(event.payload)
