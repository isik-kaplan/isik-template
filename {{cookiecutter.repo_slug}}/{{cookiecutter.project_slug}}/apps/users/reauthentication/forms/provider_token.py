from allauth.core import context
from allauth.headless.socialaccount.inputs import ProviderTokenInput as _ProviderTokenInput
from allauth.socialaccount.adapter import get_adapter
from allauth.socialaccount.models import SocialApp


APPLE = "apple"


class ProviderTokenInput(_ProviderTokenInput):
    """allauth asks which client a token is for, compared whole. Apple's is a pair here (the web's Services ID and
    the app's bundle id) and its sheet names neither, so the configured one is filled in: the token's signed
    audience is still checked against both."""

    def clean(self):
        token = self.data.get("token")
        if self.cleaned_data.get("provider") == APPLE and isinstance(token, dict) and "client_id" not in token:
            try:
                app = get_adapter().get_app(context.request, APPLE)
            except SocialApp.DoesNotExist:
                # Apple is not set up: allauth's own refusal says so.
                return super().clean()
            self.data = {**self.data, "token": {**token, "client_id": app.client_id}}
        return super().clean()
