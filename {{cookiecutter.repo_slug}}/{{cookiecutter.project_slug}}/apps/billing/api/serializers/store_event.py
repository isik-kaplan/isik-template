from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.billing.event_types import label_of
from apps.billing.models import InboundEvent
from apps.billing.outcomes import OUTCOME_OF, StoreEventOutcome
from apps.common.api.serializers import BaseModelSerializer
from apps.users.names import label


class StoreEventSerializer(BaseModelSerializer):
    """A store's webhook as the list shows it: what it told, about whom, and what became of it."""

    event_type_label = serializers.SerializerMethodField(help_text="How staff read its type.")
    outcome = serializers.SerializerMethodField(help_text="Handled, still waiting to be, or given up on.")
    person = serializers.UUIDField(
        source="person.pk", allow_null=True, read_only=True, help_text="The account it is about, or null."
    )
    person_label = serializers.SerializerMethodField(help_text="That account's name, handle or address, or null.")

    class Meta:
        model = InboundEvent
        fields = ["id", "source", "event_type", "event_type_label", "outcome", "person", "person_label", "received_at"]
        read_only_fields = fields

    def get_event_type_label(self, event) -> str:
        return label_of(event.event_type)

    @extend_schema_field(serializers.ChoiceField(choices=StoreEventOutcome.choices))
    def get_outcome(self, event):
        return OUTCOME_OF[event.state]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_person_label(self, event):
        return label(event.person) if event.person else None
