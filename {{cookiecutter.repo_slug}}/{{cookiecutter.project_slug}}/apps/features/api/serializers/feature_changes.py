from rest_framework import serializers

from apps.features.api.serializers.effect_changes import EffectChangesSerializer


class FeatureChangesSerializer(serializers.Serializer):
    """What holding a feature changes - or, with no feature, what holding nothing gives - in every effect."""

    feature = serializers.CharField(allow_null=True, help_text="The feature's name; none for the baseline.")
    offered = serializers.BooleanField(
        allow_null=True, help_text="Whether anybody may read its summary; none for the baseline."
    )
    adds = serializers.BooleanField(help_text="Whether it is an add-on, whose numbers are added on top of a plan's.")
    effects = EffectChangesSerializer(many=True)
