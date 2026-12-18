from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.invitations.models import PublicInvitation
from apps.users.names import label


class PublicInvitationSerializer(BaseModelSerializer):
    """A join link. Its token is here so it can be copied again; issuers may already use the link."""

    issued_by_name = serializers.SerializerMethodField(help_text="Who made it, while their account exists.")
    redemption_count = serializers.IntegerField(
        source="redemptions.count", read_only=True, help_text="How many people signed up through it."
    )
    token = serializers.CharField(read_only=True, help_text="The link's token, for the URL it is shared at.")

    class Meta:
        model = PublicInvitation
        fields = [
            "id",
            "label",
            "expires_at",
            "max_uses",
            "names_issuer",
            "is_revoked",
            "token",
            "redemption_count",
            "issued_by",
            "issued_by_name",
            "created_at",
            "updated_at",
        ]
        # Revoked by its own action, never by an edit.
        read_only_fields = [
            "id",
            "is_revoked",
            "token",
            "redemption_count",
            "issued_by",
            "issued_by_name",
            "created_at",
            "updated_at",
        ]

    def get_issued_by_name(self, invitation) -> str | None:
        return label(invitation.issued_by) if invitation.issued_by else None
