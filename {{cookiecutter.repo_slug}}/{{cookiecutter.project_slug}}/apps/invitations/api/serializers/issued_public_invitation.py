from isik.django.drf.serializers.registry import SerializerRegistryExemption
from rest_framework import serializers

from apps.invitations.api.serializers.public_invitation import PublicInvitationSerializer


class IssuedPublicInvitationSerializer(serializers.Serializer):
    """A new join link with its token, which no other response carries for a moment-old link."""

    exempt_from_registry = SerializerRegistryExemption(reason="The answer to making a link, not a model.")

    invitation = PublicInvitationSerializer(read_only=True)
    token = serializers.CharField(read_only=True, help_text="The link's token.")
