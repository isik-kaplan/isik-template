from rest_framework import serializers

from apps.exports.api.serializers.data_export import DataExportSerializer


class OwnDataExportsSerializer(serializers.Serializer):
    """The signed-in person's exports, for the page they ask for one on."""

    enabled = serializers.BooleanField(help_text="Whether people may ask for their own data here.")
    keep_days = serializers.IntegerField(help_text="How many days a finished one can be downloaded.")
    next_at = serializers.DateTimeField(allow_null=True, help_text="When the next may be asked for, or null for now.")
    exports = DataExportSerializer(
        many=True,
        help_text="Newest first: those being prepared, those that can be downloaded, and their last one if it failed.",
    )
