from rest_framework import serializers

from apps.common.api.days import CountsSerializer


class InboxCountsSerializer(CountsSerializer):
    unread = serializers.IntegerField(help_text="How many of them are unread.")
