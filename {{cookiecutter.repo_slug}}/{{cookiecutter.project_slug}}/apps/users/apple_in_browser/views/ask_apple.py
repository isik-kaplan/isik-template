from urllib.parse import quote, urlencode

from allauth.socialaccount.providers.apple.views import AppleOAuth2Adapter
from django.http import HttpResponseBadRequest, HttpResponseRedirect
from django.views import View

from apps.common.links import auth_path
from apps.users.apple_in_browser.answers import DIGEST
from apps.users.apple_in_browser.configured import apple_app_or_404


class AskAppleView(View):
    """Where the app opens the browser. Built here, so the app needs no Services ID of its own."""

    def get(self, request):
        app = apple_app_or_404(request)
        state = request.GET.get("state", "")
        if not DIGEST.fullmatch(state):
            return HttpResponseBadRequest()
        asked = {
            # The Services ID; the app's bundle id after it is for the iPhone's sheet.
            "client_id": app.client_id.split(",")[0],
            "redirect_uri": request.build_absolute_uri(auth_path("apple_answered")),
            "response_type": "code id_token",
            # The only way Apple answers when asked for the email; it keeps the token out of every URL too.
            "response_mode": "form_post",
            "scope": "email",
            "state": state,
            # Signed into the token, so it answers this asking and no other.
            "nonce": state,
        }
        return HttpResponseRedirect(f"{AppleOAuth2Adapter.authorize_url}?{urlencode(asked, quote_via=quote)}")
