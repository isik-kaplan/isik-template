from rest_framework import serializers


class PickedPeopleSerializer(serializers.Serializer):
    """The people a bulk act is asked for."""

    ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100, help_text="The people, by id."
    )
