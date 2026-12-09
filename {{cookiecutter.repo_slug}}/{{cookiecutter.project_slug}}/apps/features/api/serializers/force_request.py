from isik.django.apps.features import declarations
from rest_framework import serializers


class ForceRequestSerializer(serializers.Serializer):
    """A setting staff force on somebody, with the reason they're shown."""

    holder = serializers.UUIDField()
    name = serializers.CharField(help_text="A declared setting's name.")
    value = serializers.JSONField(allow_null=True)
    reason = serializers.CharField(allow_blank=True, default="")

    def validate_name(self, value):
        if value not in declarations.settings:
            raise serializers.ValidationError("No setting by that name is declared.")
        return value
