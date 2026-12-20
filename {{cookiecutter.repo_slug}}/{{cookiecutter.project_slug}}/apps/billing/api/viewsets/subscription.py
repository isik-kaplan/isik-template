from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated

from apps.billing.api.serializers.subscription import StoreSubscriptionSerializer
from apps.billing.api.switch import WhileBillingIsOn
from apps.billing.models import Subscription


class SubscriptionViewSet(WhileBillingIsOn, mixins.ListModelMixin, viewsets.GenericViewSet):
    """The signed-in person's store subscriptions, as the store last told of them: for showing, never for access."""

    endpoint = "subscriptions"
    serializer_class = StoreSubscriptionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        # By key: the schema generator asks with nobody signed in, whose key matches no holder.
        return Subscription.objects.filter(holder__pk=self.request.user.pk).order_by("-expires_at")
