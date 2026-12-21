from rest_framework import serializers


class ReleaseNotesSerializer(serializers.Serializer):
    """A release and what it brings, as the people who use it see it."""

    version = serializers.CharField(help_text="MAJOR.MINOR.PATCH.")
    date = serializers.DateField(help_text="The day it was released.")
    notes = serializers.ListField(child=serializers.CharField(), help_text="What it brings, one sentence each.")
