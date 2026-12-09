from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.users.names import label


class SupportActorSerializer(serializers.Serializer):
    """Mixed into the account history: the name of whoever from support made a change while signed in as the
    person, which the history context's `impersonator` names (apps.common.middleware.history)."""

    support_by = serializers.SerializerMethodField(
        help_text="Who from support made this change while signed in as the person, or null."
    )

    def get_support_by(self, event) -> str | None:
        # The history's rows carry the context as its metadata, already a dict.
        impersonator = (event.pgh_context or {}).get("impersonator")
        if not impersonator:
            return None
        names = self.context.setdefault("support_names", {})
        if impersonator not in names:
            found = get_user_model()._default_manager.filter(pk=impersonator).first()
            names[impersonator] = None if found is None else label(found)
        return names[impersonator]
