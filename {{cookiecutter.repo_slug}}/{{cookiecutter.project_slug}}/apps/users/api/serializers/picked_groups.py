from rest_framework import serializers


class PickedGroupsSerializer(serializers.Serializer):
    """Several groups, by id."""

    ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100, help_text="The groups, by id."
    )
