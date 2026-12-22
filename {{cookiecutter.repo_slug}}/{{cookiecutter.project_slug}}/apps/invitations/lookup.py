"""The invitation a visitor is carrying, from the token they claimed.

On the session, not the URL: a provider signup leaves this origin and comes back several redirects later. An app has no
session before it signs in, so it sends the token it claimed in a header instead.
"""

from django.conf import settings

from apps.invitations.models import DirectInvitation, PublicInvitation
from apps.invitations.services import is_open
from apps.invitations.tokens import digest


SESSION_KEY = "invitation_token"
HEADER = "X-Invitation-Token"


def find(token):
    """The open invitation behind a token, or None; a wrong token misses the same way as a spent one."""
    if not settings.INVITATIONS_ENABLED:
        return None
    hashed = digest(token)
    invitation = (
        DirectInvitation.objects.filter(token_hash=hashed).first()
        or PublicInvitation.objects.filter(token_hash=hashed).first()
    )
    return invitation if invitation is not None and is_open(invitation) else None


def carried_by(request):
    session = getattr(request, "session", None)
    token = (session.get(SESSION_KEY) if session is not None else None) or request.headers.get(HEADER)
    return find(token) if token else None
