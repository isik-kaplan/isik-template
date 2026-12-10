{% set gated = cookiecutter.social_login != "excluded" or cookiecutter.phone != "excluded" -%}
"""allauth's headless routes without the v1/ allauth puts under each client; v0/ versions this API already."""
{%- if gated %}

import copy
import functools
{%- endif %}

from allauth.headless import app_settings
from allauth.headless.constants import Client
from allauth.headless.urls import build_urlpatterns
{%- if gated %}
from django.conf import settings
{%- endif %}
from django.core.exceptions import ImproperlyConfigured
{%- if gated %}
from django.http import Http404
{%- endif %}
from django.urls import URLResolver, include, path

from apps.users.headless_spec import ALLAUTH_VERSION


app_name = "headless"

# allauth mounts these whatever the login methods; with no phone number on an account, its adapter raises.
PHONE_ROUTES = frozenset({"manage_phone", "verify_phone", "resend_phone_verification_code"})

{%- if cookiecutter.social_login != "excluded" %}

# Everything a password is typed or set through but login, which the admin's sign-in page needs: with
# SOCIAL_LOGIN_ONLY each is not found, and the backends let a superuser's password alone through login.
PASSWORD_ROUTES = frozenset({"signup", "reauthenticate", "request_password_reset", "reset_password", "change_password"})

# allauth's socialaccount routes, which answer only while SOCIAL_LOGIN__ENABLED is on.
SOCIAL_ROUTES = frozenset({"manage_providers", "provider_signup", "redirect_to_provider", "provider_token"})


def with_passwords_only(view):
    """Asked per request rather than left unmounted, so the setting holds wherever it is read. None of the
    PASSWORD_ROUTES captures anything from its path, so the request is all a view is called with."""

    @functools.wraps(view)
    def answer(request):
        if settings.SOCIAL_LOGIN_ONLY:
            raise Http404
        return view(request)

    # So a gated replacement (apps.users.reauthentication.routing) keeps the setting too.
    answer.needs_passwords = True
    return answer
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}


def while_phones_are_on(view):
    """Not found while ACCOUNTS__PHONE__ENABLED is off, asked per request like the passwords' setting. None of
    the PHONE_ROUTES captures anything from its path either."""

    @functools.wraps(view)
    def answer(request):
        if not settings.PHONE_ENABLED:
            raise Http404
        return view(request)

    answer.needs_phones = True
    return answer
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}


def while_social_login_is_on(view):
    """Not found while SOCIAL_LOGIN__ENABLED is off, asked per request like the passwords' setting. None of
    the SOCIAL_ROUTES captures anything from its path either."""

    @functools.wraps(view)
    def answer(request):
        if not settings.SOCIAL_LOGIN_ENABLED:
            raise Http404
        return view(request)

    answer.needs_social_login = True
    return answer
{%- endif %}


def unversioned(client):
    built = build_urlpatterns(client)
    # Unwrapping anything but allauth's one v1/ would mount part of its API and lose the rest silently.
    if len(built) != 1 or str(built[0].pattern) != ALLAUTH_VERSION:
        raise ImproperlyConfigured(
            f"allauth's headless routes for {client.value} are no longer one {ALLAUTH_VERSION}: {built!r}"
        )
    return served(built[0].url_patterns)


def served(patterns):
{%- if cookiecutter.phone == "excluded" and cookiecutter.social_login == "excluded" %}
    """`patterns` without the PHONE_ROUTES, at any depth."""
{%- elif cookiecutter.phone == "excluded" %}
    """`patterns` without the PHONE_ROUTES and with the PASSWORD_ROUTES behind the setting, at any depth."""
{%- elif cookiecutter.social_login == "excluded" %}
    """`patterns` with the PHONE_ROUTES behind their setting, at any depth."""
{%- else %}
    """`patterns` with the PHONE_ROUTES and PASSWORD_ROUTES each behind its setting, at any depth."""
{%- endif %}
    kept = []
    for pattern in patterns:
        if isinstance(pattern, URLResolver):
            pattern = URLResolver(
                pattern.pattern,
                served(pattern.url_patterns),
                pattern.default_kwargs,
                pattern.app_name,
                pattern.namespace,
            )
        elif pattern.name in PHONE_ROUTES:
{%- if cookiecutter.phone == "excluded" %}
            continue
{%- else %}
            pattern = copy.copy(pattern)
            pattern.callback = while_phones_are_on(pattern.callback)
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
        elif pattern.name in PASSWORD_ROUTES:
            pattern = copy.copy(pattern)
            pattern.callback = with_passwords_only(pattern.callback)
        elif pattern.name in SOCIAL_ROUTES:
            pattern = copy.copy(pattern)
            pattern.callback = while_social_login_is_on(pattern.callback)
{%- endif %}
        kept.append(pattern)
    return kept


def headless_urlpatterns():
    """The tree allauth.headless.urls builds, namespaces and all, minus v1/."""
    patterns = [
        path(f"{client.value}/", include((unversioned(client), app_name), namespace=client.value))
        for client in (Client.BROWSER, Client.APP)
        if client in app_settings.CLIENTS
    ]
    if app_settings.SERVE_SPECIFICATION:
        patterns.append(path("", include("allauth.headless.spec.urls")))
    return patterns


urlpatterns = headless_urlpatterns()
