from rest_framework import serializers

from apps.features.effect_kinds import KINDS


class EffectColumnSerializer(serializers.Serializer):
    """One value an effect holds."""

    name = serializers.CharField(help_text="The column's name, the key a change names it by.")
    label = serializers.CharField(help_text="Its name, as staff read it.")
    kind = serializers.ChoiceField(choices=[(kind, kind) for kind in KINDS], help_text="What kind of value it is.")
    combine = serializers.CharField(help_text="How several plans' values make one: max, min, any or union.")
    baseline = serializers.JSONField(help_text="Its value where no feature sets it, as the code declares it.")
