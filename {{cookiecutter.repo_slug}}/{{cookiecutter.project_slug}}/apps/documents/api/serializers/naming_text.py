from isik.django.apps.documents.choices import Status
from rest_framework import serializers


class NamingTextSerializer(serializers.Serializer):
    """A text that names the document, by the version it belongs to."""

    version = serializers.UUIDField(source="version.pk", help_text="The version the text is one of.")
    title = serializers.CharField(source="version.document.title", help_text="The title of the document naming it.")
    label = serializers.CharField(source="version.label", help_text="The label of the version naming it.")
    language = serializers.CharField(help_text="The text's language.")
    status = serializers.ChoiceField(
        source="version.status", choices=Status.choices, help_text="Whether that version is a draft or published."
    )
