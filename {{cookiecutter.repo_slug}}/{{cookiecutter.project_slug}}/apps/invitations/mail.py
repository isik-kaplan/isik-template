from allauth.account.adapter import get_adapter
from django.conf import settings

from apps.invitations.holder import grants, inviter


TEMPLATE = "invitations/email/direct_invitation"
CODE_TEMPLATE = "invitations/email/address_code"


def invitation_url(token):
    """The web app's page, not the API: whoever opens it sees what it carries and may decline."""
    return f"{settings.FRONTEND_ORIGIN}/auth/invitation/{token}"


def send_direct_invitation(invitation, *, token, invited_by):
    """The only way the token leaves while mail is delivered; printed to the console, its issuer is answered with the
    link instead."""
    get_adapter().send_mail(
        TEMPLATE,
        invitation.email,
        {
            "invited_by": invited_by,
            "invitation_url": invitation_url(token),
            "expires_at": invitation.expires_at,
            **grants(invitation),
        },
    )


def send_address_code(invitation, *, user, code):
    get_adapter().send_mail(
        CODE_TEMPLATE, user.email, {"user": user, "code": code, "invited_by": inviter(invitation), **grants(invitation)}
    )
