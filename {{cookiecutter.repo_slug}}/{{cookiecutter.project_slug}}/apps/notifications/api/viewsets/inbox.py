from django.contrib.auth import get_user_model
from django.db.models import Exists, OuterRef, UUIDField
from django.db.models.functions import Cast
{%- if cookiecutter.offline != "excluded" %}
from django.utils import timezone
{%- endif %}
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from isik.django.apps.notifications import drf
{%- if cookiecutter.offline != "excluded" %}
from isik.django.drf.viewsets import NoPrecondition
{%- endif %}
from isik.django.drf.viewsets.schema_generation import none_during_schema_generation
{%- if cookiecutter.offline != "excluded" %}
from rest_framework.response import Response
{%- endif %}

from apps.notifications.api.serializers.inbox_item import InboxItemSerializer{% if cookiecutter.offline != "excluded" %}
from apps.notifications.api.serializers.inbox_read import InboxReadSerializer{% endif %}


UNREAD = OpenApiParameter("unread", bool, description="Only the unread notifications.")
KIND = OpenApiParameter("kind", str, many=True, description="Only these kinds of notification, by key.")


@extend_schema_view(list=extend_schema(parameters=[UNREAD, KIND]))
class InboxViewSet(drf.InboxViewSet):
    """The signed-in person's notifications, newest first: ?unread=true for the unread, ?kind= for some kinds, marked
    read one at a time or all at once."""

    endpoint = "inbox"
{%- if cookiecutter.offline != "excluded" %}
    precondition_exempt_actions = {
        **drf.InboxViewSet.precondition_exempt_actions,
        "partial_update": NoPrecondition(reason="an item is only ever marked read, and two devices doing it agree"),
    }
{%- endif %}

    @none_during_schema_generation
    def get_queryset(self):
        # actor_id is isik's loose text id; the user table keys by UUID.
        staff = get_user_model()._default_manager.filter(pk=Cast(OuterRef("actor_id"), UUIDField()), is_staff=True)
        items = super().get_queryset().annotate(actor_is_staff=Exists(staff))
        kinds = self.request.query_params.getlist("kind") if self.action == "list" else []
        return items.filter(kind__name__in=kinds) if kinds else items

    def get_serializer_class(self):
        return InboxItemSerializer
{%- if cookiecutter.offline != "excluded" %}

    @extend_schema(request=InboxReadSerializer, responses=InboxItemSerializer)
    def partial_update(self, request, *args, **kwargs):
        """Marks it read, as a device that was offline does: at the time it was read there, unless it already was."""
        item = self.get_object()
        asked = InboxReadSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        # A device's clock may be wrong: never before it came, nor later than now.
        read_at = min(max(asked.validated_data["read_at"], item.created_at), timezone.now())
        self.get_queryset().filter(pk=item.pk, read_at__isnull=True).update(read_at=read_at)
        return Response(self.get_serializer(self.get_queryset().get(pk=item.pk)).data)
{%- endif %}
