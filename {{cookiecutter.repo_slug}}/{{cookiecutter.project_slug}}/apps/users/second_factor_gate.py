"""Somebody signed in who must have a second factor and has none reaches only what setting one up needs: who they
are, signing in and out, proving it is them, and the factors themselves - and the list of legal documents, which
anyone reads and every page's footer shows, the setup page's too. Everything else answers 403 with
SECOND_FACTOR_REQUIRED_CODE and the header, which web and mobile route to their setup page.

A middleware rather than a DRF policy, so allauth's views are held too. Tokens are never asked here: see
apps.users.token_pause."""

import re

from allauth.headless.internal.sessionkit import authenticate_by_x_session_token
from django.http import JsonResponse
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.middleware import Middleware

from apps.common.logging import SECOND_FACTOR_DEMANDED, log
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import impersonator_pk
{%- endif %}
from apps.users.second_factor_requirement import missing


SECOND_FACTOR_REQUIRED_CODE = "second_factor_required"
SECOND_FACTOR_REQUIRED_MESSAGE = _("Set up two-factor authentication to go on.")
# The clients read it as they read X-Reauthentication-Required, off allauth's answers and DRF's alike.
SECOND_FACTOR_REQUIRED_HEADER = "X-Second-Factor-Required"

# Per host, what is let through: the rest of each host is refused.
LET_THROUGH = {
    "api": re.compile(r"^/v0/(users/me/(reauthentication/)?|documents/|schema/.*)$"),
    # allauth's auth/ is signing in and out and proving it is them, which a provider finishes at its callback;
    # account/authenticators is the factors.
    "auth": re.compile(
        r"^/v0/((browser|app)/(auth/.*|config|account/authenticators(/.*)?)|provider-callback/.*|openapi\..*)$"
    ),
}


def signed_in_by_session(request):
    """Whoever a session cookie or allauth's X-Session-Token signed in, or None for tokens and nobody."""
    if request.user.is_authenticated:
        return request.user
    token = request.headers.get("X-Session-Token")
    found = authenticate_by_x_session_token(token) if token else None
    return None if found is None else found.user


def let_through(request):
    host = getattr(request, "host", None)
    allowed = LET_THROUGH.get(getattr(host, "name", None))
    return allowed is not None and allowed.match(request.path) is not None


class SecondFactorGateMiddleware(Middleware):
    def before(self, request):
        if let_through(request):
            return None
        user = signed_in_by_session(request)
        if user is None:
            return None
{%- if cookiecutter.impersonation != "excluded" %}
        # Support signed in as them already proved who they are, and can't set a factor up for them.
        if impersonator_pk(request) is not None:
            return None
{%- endif %}
        if not missing(user):
            return None
        log(SECOND_FACTOR_DEMANDED, user=str(user.pk), path=request.path)
        response = JsonResponse(
            {"detail": str(SECOND_FACTOR_REQUIRED_MESSAGE), "code": SECOND_FACTOR_REQUIRED_CODE}, status=403
        )
        response[SECOND_FACTOR_REQUIRED_HEADER] = "1"
        return response
