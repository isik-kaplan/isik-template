from urllib.parse import urlencode

from allauth.decorators import rate_limit
from django.http import HttpResponse, HttpResponseBadRequest
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_exempt

from apps.users.apple_in_browser.answers import DIGEST, keep
from apps.users.apple_in_browser.configured import apple_app_or_404


# Apple's are under 2 KB; anybody can post here, and what they post is kept.
LONGEST_TOKEN = 8192
# Naming the package, so no other app that claims the scheme is handed the link.
APP_LINK = "intent://apple?{answer}#Intent;scheme={{ cookiecutter.project_slug }};package={{ cookiecutter.app_id }};end"


@method_decorator(csrf_exempt, name="dispatch")
@method_decorator(rate_limit(action="login"), name="post")
class AppleAnsweredView(View):
    """Where Apple has the browser post its answer: the token is kept here, and the app is sent the code for it."""

    def post(self, request):
        apple_app_or_404(request)
        state = request.POST.get("state", "")
        if not DIGEST.fullmatch(state):
            return HttpResponseBadRequest()
        token = request.POST.get("id_token")
        if token and len(token) <= LONGEST_TOKEN:
            answer = {"state": state, "code": keep(state, token)}
        elif request.POST.get("error") == "user_cancelled_authorize":
            answer = {"state": state, "error": "cancelled"}
        else:
            answer = {"state": state, "error": "failed"}
        # Django's own redirect refuses the scheme, and this one's target is fixed.
        return HttpResponse(status=302, headers={"Location": APP_LINK.format(answer=urlencode(answer))})
