from rest_framework import serializers


class CurrentDocumentSerializer(serializers.Serializer):
    """The version of a document in force, in the language asked for or the nearest one it has."""

    key = serializers.SlugField(help_text="The document's slug.")
    label = serializers.CharField(help_text="Which version is in force: 3, or 2.1.0.")
    requires_reacceptance = serializers.BooleanField(
        help_text="Whether people who agreed to an earlier version agree to it again."
    )
    effective_at = serializers.DateTimeField(
        allow_null=True, help_text="When it came into force; null if on publishing."
    )
    published_at = serializers.DateTimeField(help_text="When it was published: the version is frozen from then on.")
    language = serializers.CharField(help_text="The language of the text given, which may not be the one asked for.")
    markdown = serializers.CharField(help_text="The text as Markdown; an image reads attachment:<id>.")
