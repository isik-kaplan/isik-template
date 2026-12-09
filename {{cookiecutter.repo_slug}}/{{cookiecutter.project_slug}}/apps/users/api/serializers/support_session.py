from rest_framework import serializers

from apps.impersonation.models.support_session import SupportSession


class SupportSessionSerializer(serializers.ModelSerializer):
    """A time support signed in as the person, as they see it in their sessions list."""

    session = serializers.PrimaryKeyRelatedField(
        source="user_session",
        read_only=True,
        allow_null=True,
        help_text="The id of the session it ran in, as the sessions list names it, while that session lasts.",
    )

    class Meta:
        model = SupportSession
        fields = ["id", "impersonator_label", "session", "created_at", "ended_at"]
        read_only_fields = fields
