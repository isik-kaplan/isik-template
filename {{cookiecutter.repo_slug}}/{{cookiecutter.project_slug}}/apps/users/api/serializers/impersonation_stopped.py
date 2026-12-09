from rest_framework import serializers


class StoppedSerializer(serializers.Serializer):
    user = serializers.UUIDField(help_text="Whom support was signed in as, so the admin can go back to them.")
