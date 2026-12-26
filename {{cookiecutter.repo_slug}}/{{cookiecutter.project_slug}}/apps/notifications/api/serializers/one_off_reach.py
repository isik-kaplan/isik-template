from rest_framework import serializers

from apps.notifications.api.serializers.one_off_notice import CHANNELS


class OneOffReachSerializer(serializers.Serializer):
    """How many people that is now, and where a notice may go out here."""

    people = serializers.IntegerField(
        read_only=True, help_text="Those it would be written to, before what each has turned off."
    )
    channels = serializers.ListField(
        child=serializers.ChoiceField(choices=[str(channel) for channel in CHANNELS]),
        read_only=True,
        help_text="The channels a notice may go out on here.",
    )
