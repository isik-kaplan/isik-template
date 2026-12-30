from allauth.account import app_settings
from allauth.account.internal.flows.phone_verification import ChangePhoneVerificationProcess
from allauth.core.exceptions import RateLimited
from allauth.headless.account.views import ResendPhoneVerificationCodeView as _ResendPhoneVerificationCodeView
from allauth.headless.base.response import APIResponse, ConflictResponse, RateLimitResponse


class ResendPhoneCodeView(_ResendPhoneVerificationCodeView):
    """allauth's texts another code only while signing in; this does for a signed-in person's new number too. It asks
    for no proof: one was given for that number."""

    def post(self, request, *args, **kwargs):
        if not request.user.is_authenticated:
            return super().post(request, *args, **kwargs)
        waiting = ChangePhoneVerificationProcess.resume(request)
        if not waiting or waiting.is_resend_quota_reached(app_settings.PHONE_VERIFICATION_MAX_RESEND_COUNT):
            return ConflictResponse(request)
        try:
            with waiting.state_transaction():
                waiting.record_resend()
                waiting.send()
        except RateLimited:
            return RateLimitResponse(request)
        return APIResponse(request)
