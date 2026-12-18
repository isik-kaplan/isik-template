from isik.django.drf.serializers.registry import SerializerRegistryExemption
from rest_framework import serializers

from apps.users.models.group import Group
from apps.users.permissions import PERMISSION_NAMES


class IssueDirectInvitationSerializer(serializers.Serializer):
    """What an issuer sends; the issuer is whoever is signed in, and the token isn't a column."""

    exempt_from_registry = SerializerRegistryExemption(reason="The body of issuing one, not a model's serializer.")

    email = serializers.EmailField(help_text="Where to send it.")
    expires_at = serializers.DateTimeField(
        required=False, allow_null=True, default=None, help_text="When it stops working. Empty never lapses."
    )
    strict_to_email = serializers.BooleanField(
        default=True, help_text="Whoever accepts must sign up with this address."
    )
    grants_is_staff = serializers.BooleanField(default=False, help_text="Accepting makes them staff.")
    grants_is_superuser = serializers.BooleanField(default=False, help_text="Accepting makes them a superuser.")
    grants_permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=PERMISSION_NAMES),
        required=False,
        default=list,
        help_text="Permission names accepting grants them directly.",
    )
    grants_groups = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Group.objects.all(),
        required=False,
        default=list,
        help_text="Groups accepting puts them in.",
    )
