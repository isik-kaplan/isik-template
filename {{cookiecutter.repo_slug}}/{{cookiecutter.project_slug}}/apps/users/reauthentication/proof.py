"""Proving again that somebody is who the session says.

Not allauth's `did_recently_reauthenticate`, which knows nothing of a provider's own re-login. A proof is a
real re-authentication in this session (not a sign-in) younger than `ACCOUNT_REAUTHENTICATION_TIMEOUT`, and
is single-use.
"""

import math
import time
from contextlib import suppress
from types import SimpleNamespace
{%- if cookiecutter.social_login != "excluded" %}
from urllib.parse import urlencode, urlsplit, urlunsplit
{%- endif %}

from allauth.account import app_settings as account_settings
from allauth.account.authentication import get_authentication_records
{%- if cookiecutter.social_login != "excluded" %}
from allauth.account.internal.flows.login import record_authentication
{%- endif %}
from allauth.account.internal.flows.reauthentication import get_reauthentication_flows
{%- if cookiecutter.social_login != "excluded" %}
from allauth.socialaccount.models import SocialAccount
from django.conf import settings
{%- endif %}
from django.contrib.sessions.backends.base import UpdateError

from apps.common.logging import {% if cookiecutter.social_login != "excluded" %}REAUTHENTICATION_PROVED, {% endif %}REAUTHENTICATION_SPENT, log
from apps.users.sign_in_session import session_of


# On the session: a proof belongs to the sign-in that earned it.
SPENT_AT_SESSION_KEY = "reauthentication_spent_at"

{%- if cookiecutter.social_login != "excluded" %}

# Stashed provider state, bound to the session, so nobody outside it can write it.
PROVING_KEY = "proving_who_they_are"
ASKED_AT_KEY = "asked_at"

PROVIDER_FLOW = "provider_reauthenticate"
# The phone's own Apple or Google sheet, which hands the app a token rather than coming back to a page.
PROVIDER_TOKEN_FLOW = "provider_token_reauthenticate"
{%- endif %}
SET_PASSWORD_BY_EMAIL_FLOW = "set_password_by_email"
{%- if cookiecutter.social_login != "excluded" %}

PROVED_PARAM = "proved"
ERROR_PARAM = "error"
NOT_PROVED_ERROR = "reauthentication_failed"


def proving_state():
    """Whole seconds, like `auth_time`, or a challenge in the same second would compare as earlier."""
    return {PROVING_KEY: True, ASKED_AT_KEY: int(time.time())}


def is_proving(sociallogin):
    data = (sociallogin.state or {}).get("data") or {}
    return bool(data.get(PROVING_KEY))


def can_prove_with(provider):
    """Declared able to, in apps/users/social_login.py: a provider that can't report `auth_time` could return
    a silent sign-in from days ago."""
    return bool((provider.app.settings or {}).get("fresh_sign_in"))


def sheet_audiences(provider):
    """Who a token that proves it on the phone is for: the app, whose Apple sheet asks for Face ID or the password
    every time. The first id is the Services ID, a browser's, where Apple may ask nothing and still say it is fresh;
    an id alone could be either. Google's free library puts no nonce in its token, so it could be an old one."""
    return provider.get_auds()[1:] if provider.id == "apple" else []


def authenticated_at_provider(sociallogin):
    """The `auth_time` claim; id_token first, since its signature is verified. Google's login is its id_token's
    claims themselves, told from its userinfo by their issuer."""
    extra_data = sociallogin.account.extra_data or {}
    sources = [extra_data.get("id_token"), extra_data if "iss" in extra_data else None, extra_data.get("userinfo")]
    for claims in sources:
        claimed = claims.get("auth_time") if isinstance(claims, dict) else None
        if isinstance(claimed, int | float) and not isinstance(claimed, bool):
            return claimed
    return None


def record_a_fresh_assertion(request, sociallogin):
    """Proved when the identity is the signed-in person's and `auth_time` is after we asked."""
    user = request.user
    if not (user.is_authenticated and sociallogin.is_existing and sociallogin.user.pk == user.pk):
        return False
    challenged_at = authenticated_at_provider(sociallogin)
    if challenged_at is None or challenged_at < sociallogin.state["data"][ASKED_AT_KEY]:
        return False
    account = sociallogin.account
    record_authentication(
        request, user, "socialaccount", reauthenticated=True, provider=account.provider, uid=account.uid
    )
    log(REAUTHENTICATION_PROVED, user=str(user.pk), method="socialaccount")
    return True


def proof_outcome_url(sociallogin, proved):
    """Back to the prove page it started from, told how it went."""
    params = {PROVED_PARAM: "1"} if proved else {ERROR_PARAM: NOT_PROVED_ERROR}
    return with_query(sociallogin.state["next"], params)


def with_query(url, params):
    parts = urlsplit(url)
    query = "&".join(part for part in (parts.query, urlencode(params)) if part)
    return urlunsplit(parts._replace(query=query))

{%- endif %}


def is_a_challenge(record):
    # A login's record is never marked, whatever was typed for it.
    return bool(record.get("reauthenticated"))


def has_proven_who_they_are(request):
    user = getattr(request, "user", None)
    if not (user and user.is_authenticated):
        return False
    session = session_of(request)
    spent_at = session.get(SPENT_AT_SESSION_KEY, -math.inf)
    now = time.time()
    return any(
        is_a_challenge(record)
        and record["at"] > spent_at
        and now - record["at"] < account_settings.REAUTHENTICATION_TIMEOUT
        for record in get_authentication_records(SimpleNamespace(session=session), request.user)
    )


def spend_the_proof(request, act):
    """Everything recorded up to now stops counting, so no record has to be removed."""
    session = session_of(request)
    session[SPENT_AT_SESSION_KEY] = time.time()
    if session is not request.session:
        # No middleware saves the app's. Gone already, the act itself signed them out, as deleting the account does.
        with suppress(UpdateError):
            session.save()
    log(REAUTHENTICATION_SPENT, user=str(request.user.pk), act=act)


def ways_to_prove(request):
{%- if cookiecutter.social_login == "excluded" %}
    """In allauth's flow vocabulary. Without a password, setting one by email is offered, so nobody is
    left with no way through."""
{%- else %}
    """In allauth's flow vocabulary. Without a password, setting one by email is offered, so nobody is
    left with no way through; with SOCIAL_LOGIN_ONLY allauth's code by email is that way instead."""
{%- endif %}
    user = request.user
    flows = get_reauthentication_flows(user)
{%- if cookiecutter.social_login != "excluded" %}
    in_the_browser, on_the_phone = [], []
    # Off, no provider app is installed for an account linked earlier to answer for it.
    for account in SocialAccount.objects.filter(user=user) if settings.SOCIAL_LOGIN_ENABLED else []:
        provider = account.get_provider()
        if can_prove_with(provider):
            in_the_browser.append({"id": account.provider, "name": provider.name})
        if sheet_audiences(provider):
            on_the_phone.append({"id": account.provider, "name": provider.name})
    if in_the_browser:
        flows.append({"id": PROVIDER_FLOW, "providers": in_the_browser})
    if on_the_phone:
        flows.append({"id": PROVIDER_TOKEN_FLOW, "providers": on_the_phone})
    if not (settings.SOCIAL_LOGIN_ONLY or user.has_usable_password()):
{%- else %}
    if not user.has_usable_password():
{%- endif %}
        flows.append({"id": SET_PASSWORD_BY_EMAIL_FLOW, "email": user.email})
    return flows
