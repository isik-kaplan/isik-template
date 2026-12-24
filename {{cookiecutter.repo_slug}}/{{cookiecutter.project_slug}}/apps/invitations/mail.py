from django.conf import settings

from apps.users.adapters.account import AccountAdapter


TEMPLATE = "invitations/email/direct_invitation"


def invitation_url(token):
    """The web app's page, not the API: whoever opens it sees what it carries and may decline."""
    return f"{settings.FRONTEND_ORIGIN}/auth/invitation/{token}"


def send_direct_invitation(invitation, *, token, invited_by):
    """The only way the token leaves while mail is delivered; printed to the console, its issuer is answered with the
    link instead."""
    AccountAdapter().send_mail(
        TEMPLATE,
        invitation.email,
        {
            "invited_by": invited_by,
            "invitation_url": invitation_url(token),
            "expires_at": invitation.expires_at,
            "grants_is_staff": invitation.grants_is_staff,
            "grants_is_superuser": invitation.grants_is_superuser,
        },
    )
