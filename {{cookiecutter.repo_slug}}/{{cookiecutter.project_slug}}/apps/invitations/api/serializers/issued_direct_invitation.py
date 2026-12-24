from isik.django.drf.serializers.registry import SerializerRegistryExemption
from rest_framework import serializers

from apps.invitations.api.serializers.direct_invitation import DirectInvitationSerializer


class IssuedDirectInvitationSerializer(DirectInvitationSerializer):
    """A new invitation, with its link when no mail takes it to its address."""

    exempt_from_registry = SerializerRegistryExemption(
        reason="the answer to issuing what DirectInvitationSerializer already registers"
    )

    link = serializers.CharField(
        required=False, help_text="Only while mail goes to the console: the link to hand over, said this once."
    )

    class Meta(DirectInvitationSerializer.Meta):
        fields = [*DirectInvitationSerializer.Meta.fields, "link"]
        read_only_fields = DirectInvitationSerializer.Meta.fields
