from rest_framework import serializers

from apps.exports.api.serializers.data_export import DataExportSerializer


class PersonDataExportSerializer(serializers.Serializer):
    """How a person's exports stand, for staff: never what is in one."""

    latest = DataExportSerializer(allow_null=True, help_text="Their last one, whoever asked for it, or null.")
    next_at = serializers.DateTimeField(allow_null=True, help_text="When staff may ask for the next, or null for now.")
