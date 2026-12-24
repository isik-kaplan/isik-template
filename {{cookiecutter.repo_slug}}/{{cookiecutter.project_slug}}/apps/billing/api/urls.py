from django.urls import path
from isik.django.apps.inbound.views import receive

from apps.billing.api.switch import while_billing_is_on
from apps.billing.api.viewsets.store_event import StoreEventViewSet
from apps.billing.api.viewsets.subscription import SubscriptionViewSet
from apps.common.api.routers import AppRouter


app_name = "billing"

router = AppRouter()
router.register(SubscriptionViewSet.endpoint, SubscriptionViewSet, basename=SubscriptionViewSet.endpoint)
router.register(StoreEventViewSet.endpoint, StoreEventViewSet, basename=StoreEventViewSet.endpoint)

urlpatterns = [
    *router.urls,
    # RevenueCat's webhook, at inbound/revenuecat/: isik's receiver checks its Authorization against the secrets.
    path("inbound/<str:source>/", while_billing_is_on(receive), name="inbound"),
]
