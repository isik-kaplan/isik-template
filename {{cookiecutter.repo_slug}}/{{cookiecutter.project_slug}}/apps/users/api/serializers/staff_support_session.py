from rest_framework import serializers

from apps.impersonation.models.support_session import SupportSession


class StaffSupportSessionSerializer(serializers.ModelSerializer):
    """A time support signed in as somebody, as staff review it: who, as whom, from when until when."""

    person = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = SupportSession
        fields = ["id", "user", "person", "impersonator", "impersonator_label", "created_at", "ended_at"]
        read_only_fields = fields
