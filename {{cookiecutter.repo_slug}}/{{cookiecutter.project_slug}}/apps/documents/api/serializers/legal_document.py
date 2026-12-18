from rest_framework import serializers


class LegalDocumentSerializer(serializers.Serializer):
    """A declared legal document, titled in the request's language."""

    key = serializers.SlugField(source="slug", help_text="The document's slug: terms-of-service.")
    title = serializers.CharField(help_text="Its name, in the request's language.")
    discloses_storage = serializers.BooleanField(
        help_text="Whether its page also lists what the site keeps in a browser."
    )
