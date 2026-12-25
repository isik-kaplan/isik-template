from django.conf import settings
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db.richtext.drf import (
    RichTextModelSerializerMixin,
    RichTextReferencesField,
    RichTextSerializerField,
    RichTextVariablesField,
)
from isik.django.apps.documents.choices import Status
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.documents.models.document_text import DocumentText
from apps.documents.models.document_version import DocumentVersion


class DocumentTextSerializer(RichTextModelSerializerMixin, BaseModelSerializer):
    """One draft version's text in one language: the editor's document, or Markdown read into one."""

    version = serializers.PrimaryKeyRelatedField(
        queryset=DocumentVersion.objects.all(), help_text="The draft version it's the text of."
    )
    language = serializers.ChoiceField(choices=[code for code, _name in settings.LANGUAGES])
    body = RichTextSerializerField(required=False, help_text="The editor's document, tagged with its format.")
    variables = RichTextVariablesField(
        "body", help_text="What the body may name, each with its value or where it comes from."
    )
    references = RichTextReferencesField(
        "body", help_text="The documents the body names, each as you may see it: its text and where it links."
    )
    markdown = serializers.CharField(
        write_only=True,
        required=False,
        trim_whitespace=False,
        help_text="Markdown to read into the body, instead of giving the body itself.",
    )

    class Meta:
        model = DocumentText
        fields = [
            "id",
            "version",
            "language",
            "body",
            "variables",
            "references",
            "markdown",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        version = attrs.get("version") or self.instance.version
        if version.status != Status.DRAFT:
            raise serializers.ValidationError(_("A published version's texts can't change."))
        if self.instance and "version" in attrs and attrs["version"] != self.instance.version:
            raise serializers.ValidationError({"version": _("A text stays with its version.")})
        markdown = attrs.pop("markdown", None)
        if markdown is not None and "body" in attrs:
            raise serializers.ValidationError(_("Give the body or Markdown, not both."))
        field = DocumentText._meta.get_field("body")
        if markdown is not None:
            # Markdown the schema can't hold, an HTML block say, is the writer's to fix: a 400, not a 500.
            try:
                attrs["body"] = self.fields["body"].run_validation(field.from_markdown(markdown))
            except serializers.ValidationError as refused:
                raise serializers.ValidationError({"markdown": refused.detail}) from refused
        elif not self.instance and "body" not in attrs:
            raise serializers.ValidationError({"body": _("Give the body or Markdown.")})
        return attrs
