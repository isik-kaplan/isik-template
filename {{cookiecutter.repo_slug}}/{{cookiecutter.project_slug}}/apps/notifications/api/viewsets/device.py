from drf_spectacular.utils import extend_schema
from isik.django.apps.notifications import conf, drf
from isik.django.apps.notifications.channels.push import vapid_public_key
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.notifications.api.serializers.web_push_key import WebPushKeySerializer


class DeviceViewSet(drf.DeviceViewSet):
    """The phones and browsers your notifications are pushed to. The app registers its install when you sign in, and
    forgets it when you sign out there; a browser, once you turn its notifications on."""

    endpoint = "devices"

    @extend_schema(responses=WebPushKeySerializer)
    @action(detail=False, methods=["get"], url_path="web-push-key", pagination_class=None)
    def web_push_key(self, request):
        """The key a browser subscribes to push with, or null while web push is off."""
        key = vapid_public_key() if "WEB" in conf.setting("PUSH") else None
        return Response(WebPushKeySerializer({"key": key}).data)
