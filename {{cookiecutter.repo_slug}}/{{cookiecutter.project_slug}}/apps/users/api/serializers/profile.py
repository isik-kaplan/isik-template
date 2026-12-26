from isik.django.drf.serializers.registry import SerializerRegistryExemption

from apps.users.api.serializers.user import UserSerializer


class ProfileSerializer(UserSerializer):
    """What a device keeps of its own person: flat, and only what they may change, with the address to show."""

    exempt_from_registry = SerializerRegistryExemption(reason="a second view of the account, for devices alone to keep")

    class Meta(UserSerializer.Meta):
        fields = ["id", "username", "email", "first_name", "last_name", "language", "created_at", "updated_at"]
        read_only_fields = ["email"]
        create_only_fields = []
