from rest_framework import serializers


class DeclaredFeatureSerializer(serializers.Serializer):
    """A feature the project declares, and how many people hold it now."""

    name = serializers.CharField()
    label = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    holders = serializers.IntegerField(help_text="How many people hold it through a grant in force.")
