from drf_spectacular.utils import extend_schema_field
from isik.django.apps.notifications.kinds import kinds, text_of
from rest_framework import serializers

from apps.notifications.api.serializers.channel_setting import ChannelSettingSerializer
from apps.notifications.models import NoticeKindPolicy


class NoticeKindPolicySerializer(serializers.ModelSerializer):
    """A notification kind as declared in code: who gets it on each channel, and what writes it."""

    label = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    changeable = serializers.SerializerMethodField()

    class Meta:
        model = NoticeKindPolicy
        fields = ["id", "name", "label", "description", "channels", "changeable", "source", "status"]
        read_only_fields = fields

    def _text(self, policy, part):
        value = getattr(text_of(policy.name), part)
        return str(value) if value else ""

    def get_label(self, policy) -> str:
        return self._text(policy, "label") or policy.name

    def get_description(self, policy) -> str:
        return self._text(policy, "description")

    @extend_schema_field(ChannelSettingSerializer(many=True))
    def get_changeable(self, policy):
        declared = kinds().get(policy.name)
        if declared is None:
            return []
        now = declared.effective_policies(policy.admin_channels)
        return [
            {"channel": channel, "policy": now[channel], "declared": by_code, "allowed": allowed}
            for channel, by_code in declared.policies.items()
            if (allowed := declared.allowed_policies(channel))
        ]
