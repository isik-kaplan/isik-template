from allauth.account.signals import user_signed_up
from django.dispatch import receiver

from apps.invitations.lookup import SESSION_KEY, carried_by
from apps.invitations.models import DirectInvitation
from apps.invitations.services import accept_direct_invitation, addresses_of, meant_for, redeem_public_invitation


@receiver(user_signed_up)
def spend_the_invitation_carried(sender, request, user, **kwargs):
    """Inside the signup's transaction, so a signup that fails later takes the acceptance with it."""
    invitation = carried_by(request)
    # Popped either way, or a second signup in the same browser would use it again.
    request.session.pop(SESSION_KEY, None)
    if invitation is None or not meant_for(invitation, addresses_of(user)):
        return
    if isinstance(invitation, DirectInvitation):
        accept_direct_invitation(invitation, user)
    else:
        redeem_public_invitation(invitation, user)
