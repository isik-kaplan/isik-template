from allauth.headless.base.response import APIResponse
from allauth.headless.base.views import APIView

from apps.users.apple_in_browser.answers import collect
from apps.users.apple_in_browser.forms.apple_answer import AppleAnswerInput


class HandOverAppleTokenView(APIView):
    """The token Apple answered with, once, to sign in or connect with. It is no fresh proof: proof.sheet_audiences."""

    input_class = AppleAnswerInput

    def post(self, request, *args, **kwargs):
        token = collect(**self.input.cleaned_data)
        if token is None:
            return APIResponse(request, status=404)
        return APIResponse(request, data={"id_token": token})
