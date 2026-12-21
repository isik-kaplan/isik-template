from rest_framework import serializers


class PickedJoinLinksSerializer(serializers.Serializer):
    """Several join links, by id."""

    ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100, help_text="The join links, by id."
    )
