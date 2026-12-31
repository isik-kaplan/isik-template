from isik.django.drf.serializers.registry import SerializerRegistryExemption
from rest_framework import serializers


class InvitationSeenByHolderSerializer(serializers.Serializer):
    """What the invitation page shows whoever holds the token: no more than the mail they were sent."""

    exempt_from_registry = SerializerRegistryExemption(reason="Either kind of invitation, as its holder sees it.")

    kind = serializers.ChoiceField(choices=["personal", "public"], help_text="An invitation by email, or a join link.")
    email = serializers.EmailField(allow_null=True, help_text="Where a personal one was sent; empty for a link.")
    strict_to_email = serializers.BooleanField(help_text="Whether signing up must use that address.")
    grants_is_staff = serializers.BooleanField(help_text="Whether they join as staff.")
    grants_is_superuser = serializers.BooleanField(help_text="Whether they join as a superuser.")
    grants_groups = serializers.ListField(child=serializers.CharField(), help_text="The groups they join, by name.")
    grants_permissions = serializers.ListField(
        child=serializers.CharField(), help_text="What else they will be able to do, in words."
    )
    expires_at = serializers.DateTimeField(allow_null=True, help_text="When it stops working.")
    invited_by = serializers.CharField(
        allow_null=True, help_text="Who sent it; a link names its maker only if made to."
    )
