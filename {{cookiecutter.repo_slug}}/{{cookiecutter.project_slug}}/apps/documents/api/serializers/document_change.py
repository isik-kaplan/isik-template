from rest_framework import serializers


class DocumentChangeSerializer(serializers.Serializer):
    """What one version changed, in its writer's words."""

    label = serializers.CharField(help_text="The version.")
    note = serializers.CharField(help_text="What changed in it, as it was written: one text for every language.")
