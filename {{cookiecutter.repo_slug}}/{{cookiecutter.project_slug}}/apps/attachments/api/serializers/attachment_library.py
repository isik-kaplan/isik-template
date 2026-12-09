from django.utils.translation import gettext_lazy as _
from rest_framework import serializers


class AttachmentLibrarySerializer(serializers.Serializer):
    """A declared library: its rules, which live in code, and what it holds now."""

    key = serializers.CharField()
    label = serializers.CharField()
    add_permission = serializers.CharField(allow_null=True, help_text=_("Who may add to it; null for anybody."))
    content_types = serializers.ListField(
        child=serializers.CharField(), allow_null=True, help_text=_("The types it takes; null for any.")
    )
    max_size = serializers.IntegerField(allow_null=True, help_text=_("The largest file it takes, in bytes."))
    sweep_after = serializers.IntegerField(
        allow_null=True, help_text=_("Seconds a file it holds may go unused before it's swept; null to keep it.")
    )
    files = serializers.IntegerField(help_text=_("How many files it holds."))
    size = serializers.IntegerField(help_text=_("Their size together, in bytes."))
