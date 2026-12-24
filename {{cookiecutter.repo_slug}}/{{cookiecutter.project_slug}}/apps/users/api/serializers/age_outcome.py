from rest_framework import serializers


class AgeOutcomeSerializer(serializers.Serializer):
    """What came of it. Always a 200: a status of its own would say in the request log who was too young."""

    account_kept = serializers.BooleanField(
        help_text="False when they are too young: the account is deleted, and nobody is signed in anymore."
    )
