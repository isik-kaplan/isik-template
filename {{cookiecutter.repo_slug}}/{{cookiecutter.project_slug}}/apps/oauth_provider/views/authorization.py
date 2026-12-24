import json
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import logout
from django.http import HttpResponseRedirect
from oauth2_provider.models import get_application_model
from oauth2_provider.views import AuthorizationView as _AuthorizationView


# What DOT's consent form posts back besides `scope`, for the frontend to echo unchanged.
CONSENT_FIELDS = (
    "client_id",
    "redirect_uri",
    "response_type",
    "state",
    "nonce",
    "code_challenge",
    "code_challenge_method",
    "claims",
    "resource",
)


class AuthorizationView(_AuthorizationView):
    """Sends the browser to the frontend's consent page, which posts back to DOT's unchanged handling."""

    # A FormView answers PUT as a second POST.
    http_method_names = ["get", "post", "head", "options"]

    def get(self, request, *args, **kwargs):
        """`prompt=login` ends the session: `auth_time` reads `last_login`, which re-authenticating leaves
        alone, so only a real sign-in satisfies it."""
        if "login" in request.GET.get("prompt", "").split() and request.user.is_authenticated:
            logout(request)
            return HttpResponseRedirect(request.get_full_path())
        return super().get(request, *args, **kwargs)

    def form_valid(self, form):
        # DOT looks the application up by what was posted and takes for granted that there is one.
        if not get_application_model().objects.filter(client_id=form.cleaned_data["client_id"]).exists():
            return self._told("invalid_request")
        return super().form_valid(form)

    def form_invalid(self, form):
        """Not what the consent page posts: DOT would show the form again, which needs the request it has lost."""
        return self._told("invalid_request")

    def _told(self, error):
        return HttpResponseRedirect(f"{settings.FRONTEND_ORIGIN}/auth/oauth/error?{urlencode({'error': error})}")

    def render_to_response(self, context, **response_kwargs):
        # DOT renders its error page through here too, with no application to name.
        if "error" in context:
            return self._told(context["error"].error)
        application = context["application"]
        params = {
            "application_name": application.name,
            "application_description": application.description,
            "scope": " ".join(context["scopes"]),
            # The page words the sign-in scopes itself; these are for the permissions.
            "scopes_descriptions": json.dumps(context["scopes_descriptions"]),
        }
        for field in CONSENT_FIELDS:
            value = context.get(field)
            # DOT json-dumps an absent `claims` into the string "null"; a client's own "null" state is kept.
            if value and not (field == "claims" and value == "null"):
                params[field] = value
        return HttpResponseRedirect(f"{settings.FRONTEND_ORIGIN}/auth/oauth/authorize?{urlencode(params)}")
