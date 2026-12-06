from rest_framework import serializers


class AcceptanceSerializer(serializers.Serializer):
    """One document an account agreed to: which version, in which language, and when."""

    document = serializers.SlugField(source="text.version.document.key", help_text="The document's slug.")
    number = serializers.IntegerField(source="text.version.number", help_text="The version agreed to.")
    language = serializers.CharField(source="text.language", help_text="The language it was read in.")
    accepted_at = serializers.DateTimeField(help_text="When it was agreed to.")
