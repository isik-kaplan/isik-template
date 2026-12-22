from django.core.exceptions import ValidationError as InvalidValue
from isik.django.apps.features import declarations
from isik.django.apps.features.effects import effects
from rest_framework import serializers


class FeatureChangeRequestSerializer(serializers.Serializer):
    """What to change: whether the feature is offered, and each named effect's values, a null leaving one unset."""

    feature = serializers.CharField(
        allow_null=True, default=None, help_text="A declared feature; none for the baseline."
    )
    offered = serializers.BooleanField(required=False)
    effects = serializers.DictField(
        child=serializers.DictField(child=serializers.JSONField(allow_null=True)),
        required=False,
        help_text="By effect key, the values to set, by column. A null clears one; columns left out stay.",
    )

    def validate_feature(self, value):
        if value is not None and value not in declarations.features:
            raise serializers.ValidationError("No feature by that name is declared.")
        return value

    def validate_effects(self, value):
        cleaned, problems = {}, {}
        for key, values in value.items():
            model = effects.get(key)
            if model is None:
                problems[key] = ["No effect by that key."]
                continue
            columns = {field.name: field for field in model.effect_fields()}
            cleaned[key], wrong = {}, {}
            for name, given in values.items():
                if name not in columns:
                    wrong[name] = ["No such column."]
                    continue
                try:
                    cleaned[key][name] = None if given is None else columns[name].clean(given, None)
                except InvalidValue as invalid:
                    wrong[name] = invalid.messages
            if wrong:
                problems[key] = wrong
        if problems:
            raise serializers.ValidationError(problems)
        return cleaned

    def validate(self, attrs):
        if attrs["feature"] is None and "offered" in attrs:
            raise serializers.ValidationError({"offered": ["The baseline is nobody's to offer."]})
        return attrs
