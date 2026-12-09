from isik.django.apps.features import declarations
from rest_framework import serializers


class GrantRequestSerializer(serializers.Serializer):
    """What staff grant: a declared feature, to somebody, until a time or for good."""

    holder = serializers.UUIDField(help_text="The account it's granted to.")
    feature = serializers.CharField(help_text="A declared feature's name.")
    expires_at = serializers.DateTimeField(required=False, allow_null=True, help_text="When it ends; empty for never.")
    reference = serializers.CharField(required=False, allow_blank=True, default="", max_length=255)

    def validate_feature(self, value):
        if value not in declarations.features:
            raise serializers.ValidationError("No feature by that name is declared.")
        return value
