"""The code that confirms the address an invitation was sent to alone.

Whoever holds a passed-on invitation can sign up with the address it names. Its owner, who expects an invitation, would
open a mailed link and so let that account in. A code has to be typed in the session that signed up, which isn't theirs.
Every other address is confirmed by link.
"""

from allauth.account.internal.flows.email_verification import consume_email_verification_rate_limit
from allauth.account.internal.flows.email_verification_by_code import (
    EMAIL_VERIFICATION_CODE_SESSION_KEY,
    EmailVerificationProcess,
)
from allauth.account.models import EmailAddress
from allauth.account.stages import EmailVerificationStage, LoginStageController

from apps.invitations.mail import send_address_code
from apps.invitations.models import DirectInvitation


# How often one login may ask for another code.
RESENDS = 2


class AddressCodeProcess(EmailVerificationProcess):
    """allauth's own, which it runs only where every address is confirmed by code."""

    @classmethod
    def initiate(cls, *, request, user, email):
        process = cls(request=request, state=cls.initial_state(user, email))
        process.generate_code()
        process.send()
        process.persist()
        return process

    @classmethod
    def resume(cls, request):
        state = request.session.get(EMAIL_VERIFICATION_CODE_SESSION_KEY)
        return cls(request=request, state=state).abort_if_invalid() if state else None

    def send(self, **_):
        send_address_code(invitation_to_confirm(self.user), user=self.user, code=self.code)

    @property
    def can_resend(self):
        return not self.is_resend_quota_reached(RESENDS)


def invitation_to_confirm(user):
    """The invitation this account came by, while the one address it was sent to is still to be confirmed."""
    if EmailAddress.objects.filter(user=user, verified=True).exists():
        return None
    return DirectInvitation.objects.filter(accepted_by=user, strict_to_email=True).first()


def waiting_for_a_code(request):
    """The login this session holds up until a code is typed, and the invitation it came by; or None twice."""
    stage = LoginStageController.enter(request, EmailVerificationStage.key)
    invitation = invitation_to_confirm(stage.login.user) if stage else None
    return (stage, invitation) if invitation else (None, None)


def send_another(request, user):
    """Whether another code went out. A session whose own was held back by the rate limit has none yet to replace."""
    process = AddressCodeProcess.resume(request)
    if process is None:
        consume_email_verification_rate_limit(request, user.email, raise_exception=True)
        AddressCodeProcess.initiate(request=request, user=user, email=user.email)
        return True
    if not process.can_resend:
        return False
    process.resend()
    return True
