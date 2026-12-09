from rest_framework import serializers


class FeatureSettingSerializer(serializers.Serializer):
    """One of somebody's settings as it stands: its value, why it's that, and who forced it and why if forced."""

    name = serializers.CharField()
    label = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    value = serializers.JSONField(allow_null=True)
    origin = serializers.CharField(help_text="default, own, limited, feature_missing or forced.")
    source = serializers.CharField(allow_null=True, help_text="Who forced it, while forced.")
    reason = serializers.CharField(allow_null=True, help_text="Why it was forced, while forced.")
