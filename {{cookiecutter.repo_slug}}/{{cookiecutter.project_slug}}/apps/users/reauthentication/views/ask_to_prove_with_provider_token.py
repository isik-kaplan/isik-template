import secrets
import time

from allauth.headless.base.response import APIResponse
from allauth.headless.base.views import AuthenticatedAPIView

from apps.users.reauthentication.proof import ASKED_AT_KEY


# On the session: the nonce the next token must carry, and when it was asked for.
NONCE_KEY = "proving_with_a_token"


class AskToProveWithProviderTokenView(AuthenticatedAPIView):
    """A nonce for the phone's sheet to sign into its token, so a token from before cannot be replayed."""

    def post(self, request, *args, **kwargs):
        nonce = secrets.token_urlsafe()
        # Whole seconds, like `auth_time`.
        request.session[NONCE_KEY] = {"nonce": nonce, ASKED_AT_KEY: int(time.time())}
        return APIResponse(request, data={"nonce": nonce})
