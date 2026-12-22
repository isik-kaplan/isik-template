from isik.django.apps.notifications.kinds import text_of
from rest_framework import serializers

from apps.notifications.models import NoticeKindPolicy


class NoticeKindPolicySerializer(serializers.ModelSerializer):
    """A notification kind as declared in code: who gets it on each channel, and what writes it."""

    label = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()

    class Meta:
        model = NoticeKindPolicy
        fields = ["id", "name", "label", "description", "channels", "source", "status"]
        read_only_fields = fields

    def _text(self, policy, part):
        value = getattr(text_of(policy.name), part)
        return str(value) if value else ""

    def get_label(self, policy) -> str:
        return self._text(policy, "label") or policy.name

    def get_description(self, policy) -> str:
        return self._text(policy, "description")
