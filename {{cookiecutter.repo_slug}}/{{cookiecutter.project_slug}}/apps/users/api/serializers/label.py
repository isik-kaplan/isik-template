from apps.common.api.serializers import BaseModelSerializer
from apps.users.models.label import Label


class LabelSerializer(BaseModelSerializer):
    """A mark staff put on accounts, to find them again."""

    class Meta:
        model = Label
        fields = ["id", "slug", "name", "reason", "created_at", "updated_at"]
