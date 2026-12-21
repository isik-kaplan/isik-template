from rest_framework import serializers


class PickedInvitationsSerializer(serializers.Serializer):
    """Several invitations, by id."""

    ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100, help_text="The invitations, by id."
    )
