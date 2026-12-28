from django.urls import path
from isik.django.apps.inbound.views import receive

from apps.common.api.routers import AppRouter
{% if cookiecutter.webhooks != "excluded" -%}
from apps.notifications.api.viewsets.delivery import DeliveryViewSet
{% endif -%}
from apps.notifications.api.viewsets.device import DeviceViewSet
{% if cookiecutter.webhooks != "excluded" -%}
from apps.notifications.api.viewsets.endpoint import EndpointViewSet
{% endif -%}
from apps.notifications.api.viewsets.inbox import InboxViewSet
from apps.notifications.api.viewsets.notice_kind import NoticeKindViewSet
from apps.notifications.api.viewsets.notice_kind_policy import NoticeKindPolicyViewSet
from apps.notifications.api.viewsets.one_off_notice import OneOffNoticeViewSet
{% if cookiecutter.webhooks != "excluded" -%}
from apps.notifications.api.viewsets.staff_webhook_delivery import StaffWebhookDeliveryViewSet
from apps.notifications.api.viewsets.staff_webhook_endpoint import StaffWebhookEndpointViewSet
{% endif -%}
from apps.notifications.api.viewsets.subscription import SubscriptionViewSet
from apps.notifications.inbound_sources import MAIL_REPORTS


app_name = "notifications"

router = AppRouter()
router.register("notifications/inbox", InboxViewSet, basename=InboxViewSet.endpoint)
router.register("notifications/subscriptions", SubscriptionViewSet, basename=SubscriptionViewSet.endpoint)
router.register("notifications/kinds", NoticeKindViewSet, basename=NoticeKindViewSet.endpoint)
router.register("notifications/policies", NoticeKindPolicyViewSet, basename=NoticeKindPolicyViewSet.endpoint)
router.register("one-off-notices", OneOffNoticeViewSet, basename=OneOffNoticeViewSet.endpoint)
router.register("notifications/devices", DeviceViewSet, basename=DeviceViewSet.endpoint)
{%- if cookiecutter.webhooks != "excluded" %}
router.register("notifications/endpoints", EndpointViewSet, basename=EndpointViewSet.endpoint)
router.register("notifications/deliveries", DeliveryViewSet, basename=DeliveryViewSet.endpoint)
router.register("staff-webhook-endpoints", StaffWebhookEndpointViewSet, basename=StaffWebhookEndpointViewSet.endpoint)
router.register("staff-webhook-deliveries", StaffWebhookDeliveryViewSet, basename=StaffWebhookDeliveryViewSet.endpoint)
{%- endif %}

urlpatterns = [
    *router.urls,
    # The adapter's verifier is what lets a request in.
    path("inbound/email/", receive, {"source": MAIL_REPORTS}, name="mail-reports"),
]
