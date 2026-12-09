from rest_framework import serializers


class NextLabelSerializer(serializers.Serializer):
    """The label a document's next draft takes unless it's given one."""

    document = serializers.SlugField(help_text="The document's slug.")
    next_label = serializers.CharField(
        allow_null=True, help_text="The label the next draft takes; null where its document's labels are typed in."
    )
