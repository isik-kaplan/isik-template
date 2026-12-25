from rest_framework import serializers


class StoreEventTypeSerializer(serializers.Serializer):
    """A type of event a store may send, and how staff read it."""

    name = serializers.CharField(
        read_only=True, help_text="The type, as the store sends it and the list filters by it."
    )
    label = serializers.CharField(read_only=True, help_text="How staff read it.")
