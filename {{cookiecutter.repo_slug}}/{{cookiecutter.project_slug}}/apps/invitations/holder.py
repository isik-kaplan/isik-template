"""What the invitation page may show whoever holds a token."""

from django.utils.translation import gettext_lazy as _

from apps.invitations.models import DirectInvitation
from apps.users.names import label


# One answer for expired, spent, revoked and never issued, so a guess can't sort real tokens from invented ones.
GONE = _("This invitation is no longer open.")


def inviter(invitation):
    return label(invitation.issued_by) if invitation.issued_by else None


def grants(invitation):
    """What a personal invitation makes of whoever accepts it: groups by name, permissions by what they allow."""
    return {
        "grants_is_staff": invitation.grants_is_staff,
        "grants_is_superuser": invitation.grants_is_superuser,
        "grants_groups": list(invitation.grants_groups.order_by("name").values_list("name", flat=True)),
        "grants_permissions": list(invitation.grants_permissions.order_by("name").values_list("name", flat=True)),
    }


def as_seen_by_its_holder(invitation):
    if isinstance(invitation, DirectInvitation):
        return {
            "kind": "personal",
            "email": invitation.email,
            "strict_to_email": invitation.strict_to_email,
            **grants(invitation),
            "expires_at": invitation.expires_at,
            "invited_by": inviter(invitation),
        }
    issuer = invitation.issued_by if invitation.names_issuer else None
    return {
        "kind": "public",
        "email": None,
        "strict_to_email": False,
        "grants_is_staff": False,
        "grants_is_superuser": False,
        "grants_groups": [],
        "grants_permissions": [],
        "expires_at": invitation.expires_at,
        # A name they chose, never their address: the page is public.
        "invited_by": (issuer.get_full_name() or issuer.username or None) if issuer else None,
    }
