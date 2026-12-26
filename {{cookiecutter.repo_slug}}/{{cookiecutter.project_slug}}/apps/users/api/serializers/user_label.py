from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.users.models.user_label import UserLabel


class UserLabelSerializer(BaseModelSerializer):
    """A label an account carries, why, and who put it there."""

    slug = serializers.SlugField(source="label.slug", read_only=True, help_text="What code calls the label.")
    name = serializers.CharField(source="label.name", read_only=True, help_text="What the label reads as.")
    reason = serializers.CharField(source="label.reason", read_only=True, help_text="Why an account gets it.")
    added_by = serializers.SerializerMethodField(
        help_text="The address of whoever added it. Null: code did, their account is gone, or you only see your own."
    )

    class Meta:
        model = UserLabel
        fields = ["label", "slug", "name", "reason", "added_by", "created_at", "updated_at"]
        read_only_fields = ["label"]

    def get_added_by(self, labelling) -> str | None:
        # The person labelled may read their own account, and isn't told which of the staff it was.
        if labelling.added_by is None or not self.context["request"].user.may_see_every_account:
            return None
        return labelling.added_by.email
