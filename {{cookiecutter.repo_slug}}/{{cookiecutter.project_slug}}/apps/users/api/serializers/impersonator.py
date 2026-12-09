from rest_framework import serializers


class ImpersonatorSerializer(serializers.Serializer):
    """Who from support is signed in as the person, while they are."""

    id = serializers.CharField(help_text="The staff member's id.")
    label = serializers.CharField(help_text="What to call them.")
