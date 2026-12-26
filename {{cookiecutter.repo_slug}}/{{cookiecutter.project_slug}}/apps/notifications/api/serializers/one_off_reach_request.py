from rest_framework import serializers

from apps.notifications.audience_field import AudienceField


class OneOffReachRequestSerializer(serializers.Serializer):
    """Whom a notice would be for, before it is saved."""

    audience = AudienceField(required=False, default=dict, help_text="The People page's filters, each with its values.")
