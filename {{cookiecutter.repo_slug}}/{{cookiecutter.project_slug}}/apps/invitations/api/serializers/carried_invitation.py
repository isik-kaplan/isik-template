from isik.django.drf.serializers.registry import SerializerRegistryExemption
from rest_framework import serializers


class CarriedInvitationSerializer(serializers.Serializer):
    """Whether this visitor's signup comes through an invitation, and which address it then needs."""

    exempt_from_registry = SerializerRegistryExemption(reason="A question about the session, not a model.")

    carried = serializers.BooleanField(help_text="Whether an open invitation was claimed in this session.")
    email = serializers.EmailField(allow_null=True, help_text="The address signing up must use, if it must.")
    invited_by = serializers.CharField(allow_null=True, help_text="Who sent it, where it names an address.")
