from rest_framework import serializers


class LegalDocumentVersionTextSerializer(serializers.Serializer):
    """Which languages a version has a text in."""

    id = serializers.UUIDField(read_only=True)
    language = serializers.CharField(read_only=True)
