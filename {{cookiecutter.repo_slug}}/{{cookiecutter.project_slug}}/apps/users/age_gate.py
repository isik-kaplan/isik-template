"""Somebody signed in who still owes their birth date (apps.users.age) reaches only the question: who they are, the
answer, signing out, and the list of legal documents every page's footer shows. Everything else answers 403 with
AGE_REQUIRED_CODE and the header, which web and mobile route to the question.

Above SecondFactorGateMiddleware, which works the same: nobody sets a factor up on an account they may not have."""

import re

from django.http import JsonResponse
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.middleware import Middleware

from apps.common.logging import AGE_DEMANDED, log
from apps.users.age import unanswered
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import impersonator_pk
{%- endif %}
from apps.users.second_factor_gate import signed_in_by_session
from apps.users.site_decides import minimum_age


AGE_REQUIRED_CODE = "age_required"
AGE_REQUIRED_MESSAGE = _("Enter your date of birth to go on.")
AGE_REQUIRED_HEADER = "X-Age-Required"

# Per host, what is let through: the rest of each host is refused.
LET_THROUGH = {
    "api": re.compile(r"^/v0/(users/me/(age/(store/)?)?|documents/|schema/.*)$"),
    "auth": re.compile(r"^/v0/((browser|app)/(auth/session|config)|openapi\..*)$"),
}


def let_through(request):
    host = getattr(request, "host", None)
    allowed = LET_THROUGH.get(getattr(host, "name", None))
    return allowed is not None and allowed.match(request.path) is not None


class AgeGateMiddleware(Middleware):
    def before(self, request):
        # First, so a site that asks no age pays nothing here.
        if not minimum_age() or let_through(request):
            return None
        user = signed_in_by_session(request)
        if user is None or not unanswered(user):
            return None
{%- if cookiecutter.impersonation != "excluded" %}
        # Support signed in as them can't answer for them.
        if impersonator_pk(request) is not None:
            return None
{%- endif %}
        log(AGE_DEMANDED, user=str(user.pk), path=request.path)
        response = JsonResponse({"detail": str(AGE_REQUIRED_MESSAGE), "code": AGE_REQUIRED_CODE}, status=403)
        response[AGE_REQUIRED_HEADER] = "1"
        return response
