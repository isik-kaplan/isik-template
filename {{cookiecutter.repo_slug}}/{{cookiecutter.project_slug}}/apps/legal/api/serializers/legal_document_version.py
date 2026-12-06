from django.db import transaction
from django.utils.translation import gettext_lazy as _
from isik.django.apps.documents.choices import Status
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.legal.api.serializers.legal_document_version_text import LegalDocumentVersionTextSerializer
from apps.legal.models.legal_document import LegalDocument
from apps.legal.models.legal_document_version import LegalDocumentVersion


class LegalDocumentVersionSerializer(BaseModelSerializer):
    """A numbered version of a legal document: a draft until it's published, frozen from then on."""

    document = serializers.SlugField(source="document.key", help_text="The document's slug: terms-of-service.")
    texts = LegalDocumentVersionTextSerializer(many=True, read_only=True)
    from_version = serializers.IntegerField(
        write_only=True,
        required=False,
        min_value=1,
        help_text="Starts the draft from a copy of this version's texts, by its number; unset, it starts empty.",
    )

    class Meta:
        model = LegalDocumentVersion
        fields = [
            "id",
            "document",
            "number",
            "note",
            "status",
            "effective_at",
            "texts",
            "from_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["number", "status"]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if self.instance is None:
            return attrs
        if self.instance.status != Status.DRAFT:
            raise serializers.ValidationError(_("A published version can't change."))
        if attrs.pop("document", {}).get("key", self.instance.document.key) != self.instance.document.key:
            raise serializers.ValidationError({"document": _("A version stays with its document.")})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        document, _created = LegalDocument.objects.get_or_create(key=validated_data["document"]["key"])
        note = validated_data.get("note", "")
        number = validated_data.get("from_version")
        if number is None:
            draft = document.new_draft(note=note)
        else:
            source = document.versions.filter(number=number).first()
            if source is None:
                raise serializers.ValidationError({"from_version": _("The document has no version of that number.")})
            draft = source.new_draft(note=note)
        if validated_data.get("effective_at") is not None:
            draft.effective_at = validated_data["effective_at"]
            draft.save()
        return draft
