from isik.django.apps.features import declarations
from rest_framework import serializers


class ReleaseRequestSerializer(serializers.Serializer):
    """A forced setting staff lift, so the person's own value decides again."""

    holder = serializers.UUIDField()
    name = serializers.CharField(help_text="A declared setting's name.")

    def validate_name(self, value):
        if value not in declarations.settings:
            raise serializers.ValidationError("No setting by that name is declared.")
        return value
