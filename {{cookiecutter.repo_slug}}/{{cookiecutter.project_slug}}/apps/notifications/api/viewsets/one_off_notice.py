from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import NoIdempotencyKey
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet
from apps.notifications.api.permissions.may_send_one_off_notices import MaySendOneOffNotices
from apps.notifications.api.serializers.one_off_notice import OneOffNoticeSerializer
from apps.notifications.api.serializers.one_off_reach import OneOffReachSerializer
from apps.notifications.api.serializers.one_off_reach_request import OneOffReachRequestSerializer
from apps.notifications.models import OneOffNotice
from apps.notifications.one_off import one_off_channels, people_for
from apps.users.people_search import people_matching
from apps.users.permissions import Permission


class OneOffNoticeViewSet(ProvesWhoTheyAre, BaseModelViewSet):
    """What is said once to the people it is for. Staff read; `notifications:send:one_off_notice` drafts and sends, and
    `notifications:force:one_off_notice` also reaches people who turned such notices off."""

    model = OneOffNotice
    endpoint = "one-off-notices"
    serializer_class = OneOffNoticeSerializer
    permission_classes = [MaySendOneOffNotices]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status"]
    search_fields = ["title", "body"]
    ordering_fields = ["title", "created_at", "sending_from"]
    ordering = ["-id"]
    # It can't be taken back, and may reach everybody.
    reauthentication_acts = {"send": None}
    idempotency_exempt_actions = {
        "reach": NoIdempotencyKey(reason="counts people and writes nothing, so asking twice changes nothing"),
    }

    def get_queryset(self):
        return super().get_queryset().select_related("sent_by")

    def perform_destroy(self, one_off):
        if one_off.status != OneOffNotice.Status.DRAFT:
            raise ValidationError(_("It has been sent, so it stays."))
        super().perform_destroy(one_off)

    @extend_schema(request=None, responses=OneOffNoticeSerializer)
    @action(detail=True, methods=["post"])
    def send(self, request, pk=None):
        """Sends the draft: written to its people from the next minute on, a batch at a time."""
        one_off = self.get_object()
        if one_off.status != OneOffNotice.Status.DRAFT:
            raise ValidationError(_("It has been sent already."))
        if one_off.forced and not request.user.has_perm(Permission.NOTIFICATIONS_FORCE_ONE_OFF_NOTICE):
            raise PermissionDenied(_("You cannot force a notice on people."))
        # A label or a channel may have gone since it was drafted.
        people_matching(one_off.audience)
        if set(one_off.channels) - set(one_off_channels()):
            raise ValidationError({"channels": [_("Notices don't go out there here.")]})
        one_off.status = OneOffNotice.Status.SENDING
        one_off.sending_from = timezone.now()
        one_off.sent_by = request.user
        one_off.save()
        return Response(self.get_serializer(one_off).data)

    @extend_schema(request=OneOffReachRequestSerializer, responses=OneOffReachSerializer)
    @action(detail=False, methods=["post"])
    def reach(self, request):
        """How many people an audience is now, and the channels there are to reach them on."""
        asked = OneOffReachRequestSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        people = people_for(asked.validated_data["audience"], timezone.now()).values("pk").distinct().count()
        return Response(OneOffReachSerializer({"people": people, "channels": one_off_channels()}).data)
