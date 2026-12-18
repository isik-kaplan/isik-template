from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils.translation import gettext_lazy as _
from isik.django.apps.documents.choices import Status
from isik.django.drf.error_handling import refusal
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.documents.api.serializers.document_version_text import DocumentVersionTextSerializer
from apps.documents.declarations import legal_document
from apps.documents.models.document import Document
from apps.documents.models.document_version import DocumentVersion


class DocumentVersionSerializer(BaseModelSerializer):
    """A labelled version of a legal document: a draft until it's published, frozen from then on."""

    document = serializers.SlugField(source="document.key", help_text="The document's slug: terms-of-service.")
    texts = DocumentVersionTextSerializer(many=True, read_only=True)
    label = serializers.CharField(
        max_length=64,
        required=False,
        help_text="Which version of its document it is: 3, or 2.1.0. Given as the draft starts, or left to its "
        "document where it labels its own; never changed after.",
    )
    from_version = serializers.CharField(
        write_only=True,
        required=False,
        help_text="Starts the draft from a copy of this version's texts, by its label; unset, it starts empty.",
    )

    class Meta:
        model = DocumentVersion
        fields = [
            "id",
            "document",
            "label",
            "requires_reacceptance",
            "note",
            "status",
            "effective_at",
            "texts",
            "from_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["status"]

    def validate_document(self, key):
        if legal_document(key) is None:
            raise serializers.ValidationError(_("No document of that slug is declared."))
        return key

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if self.instance is None:
            return attrs
        if self.instance.status != Status.DRAFT:
            raise serializers.ValidationError(_("A published version can't change."))
        if attrs.pop("document", {}).get("key", self.instance.document.key) != self.instance.document.key:
            raise serializers.ValidationError({"document": _("A version stays with its document.")})
        if attrs.get("label", self.instance.label) != self.instance.label:
            raise serializers.ValidationError({"label": _("A version keeps the label it started with.")})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        document, _created = Document.objects.get_or_create(key=validated_data["document"]["key"])
        drafted = {
            "note": validated_data.get("note", ""),
            "label": validated_data.get("label"),
            "requires_reacceptance": validated_data.get("requires_reacceptance", True),
        }
        label = validated_data.get("from_version")
        if label is None:
            starts = document
        else:
            starts = document.versions.filter(label=label).first()
            if starts is None:
                raise serializers.ValidationError({"from_version": _("The document has no version of that label.")})
        try:
            draft = starts.new_draft(**drafted)
        except DjangoValidationError as refused:
            raise refusal(refused.messages[0], code=refused.code, status=400) from refused
        if validated_data.get("effective_at") is not None:
            draft.effective_at = validated_data["effective_at"]
            draft.save()
        return draft
