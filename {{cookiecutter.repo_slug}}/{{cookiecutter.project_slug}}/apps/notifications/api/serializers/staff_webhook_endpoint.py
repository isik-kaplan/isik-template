from isik.django.apps.notifications.drf import endpoint_serializer
from rest_framework import serializers

from apps.notifications.models import Endpoint


# Parked first: it is off for a reason somebody has to act on. Paused is switched off by whoever registered it.
STANDINGS = ("parked", "active", "paused")


class StaffWebhookEndpointSerializer(endpoint_serializer(Endpoint)):
    """An endpoint as staff see it: {% if cookiecutter.webhooks == "users" %}whose it is, {% endif %}its standing and when it was last sent anything,
    never its secret."""
{%- if cookiecutter.webhooks == "users" %}

    owner_email = serializers.EmailField(source="owner.email", read_only=True)
{%- endif %}
    standing = serializers.ChoiceField(choices=STANDINGS, read_only=True)
    last_delivery_at = serializers.DateTimeField(read_only=True, allow_null=True)

    class Meta(endpoint_serializer(Endpoint).Meta):
        fields = [
            *(field for field in endpoint_serializer(Endpoint).Meta.fields if field != "secret"),
{%- if cookiecutter.webhooks == "users" %}
            "owner",
            "owner_email",
{%- endif %}
            "standing",
            "last_delivery_at",
            "created_at",
        ]
        read_only_fields = fields
