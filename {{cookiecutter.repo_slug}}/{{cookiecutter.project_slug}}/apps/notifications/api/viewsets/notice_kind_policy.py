from django.core.exceptions import ValidationError as Refused
from drf_spectacular.utils import extend_schema
from isik.django.apps.notifications.sync import clear_channel_policy, set_channel_policy
from isik.django.drf.viewsets import HistoryMixin, NoPrecondition
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed, ValidationError
from rest_framework.response import Response

from apps.common.api.viewsets import BaseModelViewSet
from apps.notifications.api.permissions.may_manage_notice_policies import MayManageNoticePolicies
from apps.notifications.api.serializers.channel_policy_request import ChannelPolicyRequestSerializer
from apps.notifications.api.serializers.notice_kind_policy import NoticeKindPolicySerializer
from apps.notifications.models import NoticeKindPolicy


class NoticeKindPolicyViewSet(HistoryMixin, BaseModelViewSet):
    """Every notification kind and its channel policies, for staff, and what changed on each. The kinds are declared in
    code; holders of `notifications:manage:notice_policy` change a channel's policy where the declaration lets them."""

    model = NoticeKindPolicy
    endpoint = "notice-kind-policies"
    serializer_class = NoticeKindPolicySerializer
    permission_classes = [MayManageNoticePolicies]
    http_method_names = ["get", "post", "head", "options"]
    ordering = ["name"]
    pagination_class = None
    precondition_exempt_actions = {
        "channel": NoPrecondition(reason="sets one channel to the policy it names, so two staff racing agree"),
    }

    @extend_schema(exclude=True)
    def create(self, request, *args, **kwargs):
        """Refused: a kind is declared in code."""
        raise MethodNotAllowed(request.method)

    @extend_schema(request=ChannelPolicyRequestSerializer, responses=NoticeKindPolicySerializer)
    @action(detail=True, methods=["post"])
    def channel(self, request, *args, **kwargs):
        """Who gets this kind on one channel from now on, or back to what the code says."""
        kind = self.get_object()
        asked = ChannelPolicyRequestSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        channel, policy = asked.validated_data["channel"], asked.validated_data["policy"]
        try:
            changed = (
                clear_channel_policy(kind, channel) if policy is None else set_channel_policy(kind, channel, policy)
            )
        except Refused as refused:
            raise ValidationError({"policy": refused.messages}, code=refused.code) from refused
        return Response(self.get_serializer(changed).data)
