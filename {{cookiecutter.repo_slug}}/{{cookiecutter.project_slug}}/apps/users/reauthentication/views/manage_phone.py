from allauth.account.adapter import get_adapter
from allauth.account.internal.flows.phone_verification import ChangePhoneVerificationProcess
from allauth.headless.account.inputs import ChangePhoneInput
from allauth.headless.account.response import PhoneNumbersResponse
from allauth.headless.account.views import ManagePhoneView as _ManagePhoneView
from allauth.headless.base.response import AuthenticationResponse

from apps.users.reauthentication.gate import ProvesWhoTheyAre


class ManagePhoneView(ProvesWhoTheyAre, _ManagePhoneView):
    """The account's number, and after it the one waiting for the code texted to it, which DELETE forgets.

    That one is on the session alone: on the account, it would keep its real owner from using it."""

    # A new number signs in with the password once verified, so setting one is a change of who can.
    reauthentication_methods = frozenset({"POST"})
    input_class = {"POST": ChangePhoneInput}

    def is_an_act(self):
        # Correcting the number signup just texted happens before there is a session to prove anything with.
        return self.request.user.is_authenticated and super().is_an_act()

    def dispatch(self, request, *args, **kwargs):
        if request.method == "DELETE" and not request.user.is_authenticated:
            return AuthenticationResponse(request)
        return super().dispatch(request, *args, **kwargs)

    def get(self, request, *args, **kwargs):
        current = get_adapter().get_phone(request.user)
        numbers = [{"phone": current[0], "verified": current[1]}] if current else []
        waiting = ChangePhoneVerificationProcess.resume(request)
        if waiting:
            numbers.append({"phone": waiting.phone, "verified": False, "pending": True})
        return PhoneNumbersResponse(request, numbers)

    def delete(self, request, *args, **kwargs):
        waiting = ChangePhoneVerificationProcess.resume(request)
        if waiting:
            waiting.abort()
        return self.get(request)
