from rest_framework import serializers


class InboxReadSerializer(serializers.Serializer):
    read_at = serializers.DateTimeField(help_text="When they read it, which may be before the device was back online.")
