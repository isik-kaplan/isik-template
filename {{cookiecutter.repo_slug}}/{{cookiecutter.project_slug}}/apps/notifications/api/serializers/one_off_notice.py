from django.utils.translation import gettext_lazy as _
from isik.django.apps.notifications.channels import Channel
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.notifications.audience_field import AudienceField
from apps.notifications.models import OneOffNotice
from apps.notifications.one_off import one_off_channels
from apps.users.names import label
from apps.users.permissions import Permission


# Whatever this deployment turns on, so the API document is the same everywhere.
CHANNELS = [Channel.INBOX, Channel.EMAIL, Channel.PUSH]


class OneOffNoticeSerializer(BaseModelSerializer):
    """Something said once to the people it is for: a draft until it's sent, frozen from then on."""

    audience = AudienceField(
        required=False, help_text="The People page's filters it goes to, each with its values; none is everybody."
    )
    channels = serializers.ListField(
        child=serializers.ChoiceField(choices=[str(channel) for channel in CHANNELS]),
        allow_empty=False,
        help_text="Where it goes out.",
    )
    sent_by_label = serializers.SerializerMethodField(help_text="Who sent it, by name, or null.")

    class Meta:
        model = OneOffNotice
        fields = [
            "id",
            "title",
            "body",
            "audience",
            "channels",
            "forced",
            "marketing",
            "status",
            "sent_by_label",
            "sending_from",
            "reached",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["status", "sending_from", "reached"]

    def get_sent_by_label(self, one_off) -> str | None:
        return None if one_off.sent_by is None else label(one_off.sent_by)

    def validate_channels(self, channels):
        if set(channels) - set(one_off_channels()):
            raise serializers.ValidationError(_("Notices don't go out there here."))
        return [str(channel) for channel in one_off_channels() if channel in channels]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if self.instance is not None and self.instance.status != OneOffNotice.Status.DRAFT:
            raise serializers.ValidationError(_("It has been sent, so it can't change."))
        forced = attrs.get("forced", getattr(self.instance, "forced", False))
        if forced and attrs.get("marketing", getattr(self.instance, "marketing", False)):
            raise serializers.ValidationError({"forced": _("Marketing is never forced on somebody.")})
        may_force = self.context["request"].user.has_perm(Permission.NOTIFICATIONS_FORCE_ONE_OFF_NOTICE)
        if attrs.get("forced") and not may_force:
            raise serializers.ValidationError({"forced": _("You cannot force a notice on people.")})
        return attrs
