from django.utils import timezone
from isik.django.apps.permissions.rows import names_of
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.invitations.models import DirectInvitation
from apps.users.names import label


class DirectInvitationSerializer(BaseModelSerializer):
    """An invitation as its issuers see it. Never the token, which only the answer to issuing one may carry."""

    grants_permissions = serializers.SerializerMethodField(help_text="What accepting grants, as permission names.")
    issued_by_name = serializers.SerializerMethodField(help_text="Who sent it, while their account exists.")
    accepted_by_name = serializers.SerializerMethodField(help_text="The account accepting made, while it exists.")
    expired = serializers.SerializerMethodField(help_text="Pending, and past its expiry: it can no longer be used.")

    class Meta:
        model = DirectInvitation
        fields = [
            "id",
            "email",
            "expires_at",
            "strict_to_email",
            "grants_is_staff",
            "grants_is_superuser",
            "grants_permissions",
            "grants_groups",
            "issued_by",
            "issued_by_name",
            "status",
            "expired",
            "accepted_by",
            "accepted_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_grants_permissions(self, invitation) -> list[str]:
        return names_of(invitation.grants_permissions)

    def get_issued_by_name(self, invitation) -> str | None:
        return label(invitation.issued_by) if invitation.issued_by else None

    def get_accepted_by_name(self, invitation) -> str | None:
        return label(invitation.accepted_by) if invitation.accepted_by else None

    def get_expired(self, invitation) -> bool:
        # The server's clock, which is the one that refuses it.
        pending = invitation.status == DirectInvitation.Status.PENDING
        return pending and invitation.expires_at is not None and invitation.expires_at <= timezone.now()
