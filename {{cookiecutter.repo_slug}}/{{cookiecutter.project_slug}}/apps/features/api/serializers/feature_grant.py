from rest_framework import serializers

from apps.features.models import FeatureGrant


class FeatureGrantSerializer(serializers.ModelSerializer):
    """A feature granted to somebody: from which source, in force when, and whether it still is."""

    feature = serializers.SlugRelatedField(slug_field="name", read_only=True, help_text="The feature's name.")
    holder_email = serializers.EmailField(source="holder.email", read_only=True, help_text="Whom it's granted to.")

    class Meta:
        model = FeatureGrant
        fields = [
            "id",
            "holder",
            "holder_email",
            "feature",
            "source",
            "reference",
            "starts_at",
            "expires_at",
            "status",
            "created_at",
        ]
        read_only_fields = fields
