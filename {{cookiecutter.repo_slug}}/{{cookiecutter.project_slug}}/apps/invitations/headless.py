"""allauth's email verification routes, answering for a code while an invited account waits for one."""

from allauth.core.exceptions import RateLimited
from allauth.headless.account.views import ResendEmailVerificationCodeView as _ResendEmailVerificationCodeView
from allauth.headless.account.views import VerifyEmailView as _VerifyEmailView
from allauth.headless.base.response import APIResponse, AuthenticationResponse, ConflictResponse, RateLimitResponse

from apps.invitations.address_code import AddressCodeProcess, send_another, waiting_for_a_code
from apps.invitations.holder import inviter


class VerifyEmailView(_VerifyEmailView):
    def handle(self, request):
        self.waiting, self.invitation = waiting_for_a_code(request)
        if self.waiting is None:
            return super().handle(request)
        self.process = AddressCodeProcess.resume(request)
        if self.process is None and request.method == "POST":
            return ConflictResponse(request)
        # Past allauth's own handle(), which looks for a link.
        return super(_VerifyEmailView, self).handle(request)

    def get(self, request):
        """With a code awaited, whose; otherwise allauth's answer about a link's key."""
        if self.waiting is None:
            return super().get(request)
        data = {"email": self.invitation.email, "invited_by": inviter(self.invitation)}
        return APIResponse(request, data=data, meta={"is_authenticating": True})

    def post(self, request):
        if self.waiting is None:
            return super().post(request)
        if self.process.finish() is None:
            return ConflictResponse(request)
        self.waiting.exit()
        return AuthenticationResponse(request)


class ResendEmailVerificationCodeView(_ResendEmailVerificationCodeView):
    def post(self, request):
        waiting, _ = waiting_for_a_code(request)
        if waiting is None:
            return super().post(request)
        try:
            sent = send_another(request, waiting.login.user)
        except RateLimited:
            return RateLimitResponse(request)
        return APIResponse(request) if sent else ConflictResponse(request)
