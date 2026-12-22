from rest_framework import serializers

from apps.features.api.serializers.effect_column import EffectColumnSerializer


class EffectChangesSerializer(serializers.Serializer):
    """One effect, and what the feature's row sets in it."""

    key = serializers.CharField(help_text='The effect\'s key, "<app_label>.<model_name>".')
    label = serializers.CharField()
    columns = EffectColumnSerializer(many=True)
    sets = serializers.DictField(
        child=serializers.JSONField(),
        help_text="The columns the row sets, by name. A column left out inherits the baseline, or other plans' value.",
    )
