from isik.django.apps.notifications.choices import Policy
from rest_framework import serializers


class ChannelSettingSerializer(serializers.Serializer):
    """A channel whose policy staff may change."""

    channel = serializers.CharField()
    policy = serializers.ChoiceField(choices=Policy.choices, help_text="Who gets it now.")
    declared = serializers.ChoiceField(choices=Policy.choices, help_text="What the code says.")
    allowed = serializers.ListField(child=serializers.ChoiceField(choices=Policy.choices))
