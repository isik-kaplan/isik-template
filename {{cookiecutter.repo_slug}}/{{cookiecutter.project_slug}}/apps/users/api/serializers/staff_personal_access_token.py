from rest_framework import serializers

from apps.tokens.models import PersonalAccessToken
from apps.users.api.fields.scope import ScopeField


class StaffPersonalAccessTokenSerializer(serializers.ModelSerializer):
    """Somebody's token as staff see it: whose, what it may do, until when, and when it was last used."""

    owner = serializers.EmailField(source="user.email", read_only=True)
    scopes = ScopeField(many=True, read_only=True, help_text="What it may do.")

    class Meta:
        model = PersonalAccessToken
        fields = ["id", "user", "owner", "name", "scopes", "expires_at", "last_used_at", "created_at"]
        read_only_fields = fields
