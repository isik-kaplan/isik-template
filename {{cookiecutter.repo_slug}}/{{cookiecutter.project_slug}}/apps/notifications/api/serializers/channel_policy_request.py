from isik.django.apps.notifications.choices import Policy
from rest_framework import serializers


class ChannelPolicyRequestSerializer(serializers.Serializer):
    """Who gets a kind on one channel from now on; null puts back what the code says."""

    channel = serializers.CharField(max_length=50)
    policy = serializers.ChoiceField(choices=Policy.choices, allow_null=True)
