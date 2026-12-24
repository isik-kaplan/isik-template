from rest_framework import serializers


class ConsentApplicationSerializer(serializers.Serializer):
    """The application a consent page asks about, as the server knows it."""

    name = serializers.CharField(read_only=True, help_text="What the application is called.")
    description = serializers.CharField(read_only=True, help_text="What it does, in its owner's words.")
