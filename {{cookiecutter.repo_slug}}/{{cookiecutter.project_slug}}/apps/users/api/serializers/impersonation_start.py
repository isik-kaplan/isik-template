from rest_framework import serializers


class StartSerializer(serializers.Serializer):
    user = serializers.UUIDField(help_text="Whom to sign in as.")
