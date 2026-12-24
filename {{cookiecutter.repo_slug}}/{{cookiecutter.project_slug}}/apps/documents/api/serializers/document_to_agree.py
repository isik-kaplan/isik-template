from rest_framework import serializers

from apps.documents.api.serializers.document_change import DocumentChangeSerializer


class DocumentToAgreeSerializer(serializers.Serializer):
    """A legal document the signed-in person still has to agree to: its version in force, in their language."""

    text = serializers.UUIDField(source="text.pk", help_text="What to send back to agree to it.")
    document = serializers.SlugField(source="document.slug", help_text="The document's slug: terms-of-service.")
    title = serializers.CharField(source="document.title", help_text="Its name, in the request's language.")
    label = serializers.CharField(source="version.label", help_text="The version in force: 3, or 2.1.0.")
    language = serializers.CharField(
        source="text.language", help_text="The language of the text, which may not be the request's."
    )
    effective_at = serializers.DateTimeField(
        source="version.effective_at", allow_null=True, help_text="When it came into force; null if on publishing."
    )
    changes = DocumentChangeSerializer(
        many=True,
        help_text="What changed since the version they agreed to, newest first; the version in force's alone if they "
        "never agreed to any. Empty where nobody wrote what changed.",
    )
    page = serializers.URLField(source="version.page", help_text="The full text on the website: this very version.")
