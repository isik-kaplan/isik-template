from allauth.decorators import rate_limit
from allauth.headless.base.response import APIResponse, AuthenticationResponse
from allauth.headless.base.views import AuthenticatedAPIView
from django.utils.decorators import method_decorator
from django.utils.translation import gettext_lazy as _

from apps.users.reauthentication.forms.provider_token import ProviderTokenInput
from apps.users.reauthentication.proof import ASKED_AT_KEY, can_prove_on_the_phone_with, record_a_fresh_assertion
from apps.users.reauthentication.views.ask_to_prove_with_provider_token import NONCE_KEY


NOT_PROVED_CODE = "reauthentication_failed"


@method_decorator(rate_limit(action="reauthenticate"), name="handle")
class ProveWithProviderTokenView(AuthenticatedAPIView):
    """Proved by a token from the phone's own Apple or Google sheet: the person's own account, carrying the nonce
    asked for, signed in at the provider after it was asked for. A nonce answers one try."""

    input_class = ProviderTokenInput

    def post(self, request, *args, **kwargs):
        asked = request.session.pop(NONCE_KEY, None)
        sociallogin = self.input.cleaned_data["sociallogin"]
        claims = sociallogin.account.extra_data or {}
        if (
            asked is not None
            and claims.get("nonce") == asked["nonce"]
            and can_prove_on_the_phone_with(sociallogin.provider)
        ):
            sociallogin.lookup()
            sociallogin.state["data"] = {ASKED_AT_KEY: asked[ASKED_AT_KEY]}
            # An account linked already: matched by email alone, it is not one they connected.
            if sociallogin.account.pk is not None and record_a_fresh_assertion(request, sociallogin):
                return AuthenticationResponse(request)
        message = _("That sign-in could not confirm it is you. Try again.")
        return APIResponse(request, status=400, errors=[{"code": NOT_PROVED_CODE, "message": str(message)}])
