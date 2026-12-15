from rest_framework import serializers


class WebPushKeySerializer(serializers.Serializer):
    """What a browser subscribes to push with."""

    key = serializers.CharField(
        read_only=True,
        allow_null=True,
        help_text="The VAPID key's public half, base64url: the subscription's `applicationServerKey`. Null while "
        "web push is off, so the browser isn't offered it.",
    )
