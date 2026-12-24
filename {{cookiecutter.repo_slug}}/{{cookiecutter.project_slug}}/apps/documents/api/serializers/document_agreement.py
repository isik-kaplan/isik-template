from rest_framework import serializers


class DocumentAgreementSerializer(serializers.Serializer):
    """The texts somebody agrees to, together."""

    texts = serializers.ListField(
        child=serializers.UUIDField(),
        allow_empty=False,
        max_length=100,
        help_text="The `text` of each document agreed to.",
    )
