from rest_framework import serializers


class PeopleActivitySerializer(serializers.Serializer):
    """Several people let sign in, or stopped from it, at once."""

    ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100, help_text="The people, by id."
    )
    is_active = serializers.BooleanField(help_text="Whether they may sign in.")
