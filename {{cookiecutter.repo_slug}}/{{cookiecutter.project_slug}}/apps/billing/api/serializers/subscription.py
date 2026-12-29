from rest_framework import serializers

from apps.billing.models import Subscription


class StoreSubscriptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subscription
        fields = ["id", "product", "period", "store", "renews", "in_trial", "billing_issue", "expires_at"]
        read_only_fields = fields
