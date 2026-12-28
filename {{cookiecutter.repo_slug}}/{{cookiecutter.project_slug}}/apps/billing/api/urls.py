from django.urls import path
from isik.django.apps.inbound.views import receive

from apps.billing.api.switch import while_billing_is_on
from apps.billing.api.viewsets.store_event import StoreEventViewSet
from apps.billing.api.viewsets.subscription import SubscriptionViewSet
from apps.billing.store_backend import store_backend
from apps.common.api.routers import AppRouter


app_name = "billing"

router = AppRouter()
router.register(SubscriptionViewSet.endpoint, SubscriptionViewSet, basename=SubscriptionViewSet.endpoint)
router.register(StoreEventViewSet.endpoint, StoreEventViewSet, basename=StoreEventViewSet.endpoint)

urlpatterns = [
    *router.urls,
    # The store backend's verifier is what lets a request in.
    path("inbound/purchases/", while_billing_is_on(receive), {"source": store_backend().name}, name="inbound"),
]
