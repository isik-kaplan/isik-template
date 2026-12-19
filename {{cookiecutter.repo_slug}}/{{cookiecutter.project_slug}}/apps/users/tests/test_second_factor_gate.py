"""Somebody who must have a second factor and has none reaches only what setting one up needs."""

from importlib import import_module
from types import SimpleNamespace

import pytest
from allauth.mfa.models import Authenticator
from django.conf import settings
from django.test import Client

from apps.common.links import api_path
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.second_factor_gate import let_through


AUTH_HOST = f"auth.{settings.PARENT_HOST}"


@pytest.fixture
def required(settings):
    settings.MFA_REQUIRED = "everyone"


# Any signed-in person reads their settings, so a 200 here is the gate letting them through.
SETTINGS = api_path("features:settings-list")


HELD = {"detail": "Set up two-factor authentication to go on.", "code": "second_factor_required"}


def _through(response):
    return response.status_code == 200 and "X-Second-Factor-Required" not in response


def _refused(response):
    return response.status_code == 403 and response["X-Second-Factor-Required"] == "1" and response.json() == HELD


@pytest.mark.django_db
def test_without_a_factor_only_who_they_are_and_proving_it_answer(client, signed_in, required, logged):
    me = client.get("/v0/users/me/")
    assert me.status_code == 200
    # What the clients send them to set one up by.
    assert me.json()["second_factor"] == {"required": True, "required_from": None, "reason": "policy", "has": False}
    assert client.get("/v0/users/me/reauthentication/").status_code == 200
    assert _refused(client.get("/v0/groups/"))
    assert ("second_factor.demanded", str(signed_in.pk), "/v0/groups/") in [
        (line["event"], line.get("user"), line.get("path")) for line in logged
    ]


@pytest.mark.django_db
def test_on_the_auth_host_the_factors_and_the_session_answer_and_the_rest_waits(client, signed_in, required):
    assert client.get("/v0/browser/account/authenticators", HTTP_HOST=AUTH_HOST).status_code == 200
    assert client.get("/v0/browser/auth/session", HTTP_HOST=AUTH_HOST).status_code == 200
    assert _refused(client.get("/v0/browser/account/email", HTTP_HOST=AUTH_HOST))


@pytest.mark.django_db
def test_a_factor_lets_them_through(client, signed_in, required):
    Authenticator.objects.create(user=signed_in, type=Authenticator.Type.WEBAUTHN, data={})

    assert _through(client.get(SETTINGS))


@pytest.mark.django_db
def test_nobody_required_is_held(client, signed_in):
    assert _through(client.get(SETTINGS))


@pytest.mark.django_db
def test_the_app_is_held_by_its_session_token_too(client, signed_in, required):
    token = client.session.session_key

    assert _refused(Client().get("/v0/groups/", HTTP_X_SESSION_TOKEN=token))


@pytest.mark.django_db
@pytest.mark.parametrize("token", ["unknown", "anonymous"])
def test_a_token_naming_nobody_is_not_held(required, token):
    if token == "anonymous":
        session = import_module(settings.SESSION_ENGINE).SessionStore()
        session.create()
        token = session.session_key

    response = Client().get(SETTINGS, HTTP_X_SESSION_TOKEN=token)

    # Refused as anybody signed out is, not as somebody held.
    assert response.status_code in (401, 403)
    assert "X-Second-Factor-Required" not in response


@pytest.mark.django_db
def test_nobody_signed_in_is_not_held(client, required):
    response = client.get(SETTINGS)

    assert response.status_code in (401, 403)
    assert "X-Second-Factor-Required" not in response
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_support_signed_in_as_them_is_not_held(client, signed_in, required):
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(signed_in.pk)
    session.save()

    assert _through(client.get(SETTINGS))
{%- endif %}


@pytest.mark.parametrize(
    ("host", "path", "through"),
    [
        ("api", "/v0/users/me/", True),
        ("api", "/v0/users/me/reauthentication/", True),
        ("api", "/v0/schema/", True),
        # The footer's list, on the setup page too: held back, that page would send itself to itself.
        ("api", "/v0/documents/", True),
        ("api", "/v0/documents/terms-of-service/", False),
        ("api", "/v0/users/me/deletion/", False),
        ("auth", "/v0/app/auth/session", True),
        ("auth", "/v0/browser/config", True),
        ("auth", "/v0/browser/account/authenticators/totp", True),
        ("auth", "/v0/provider-callback/oidc/corp/login/callback/", True),
        ("auth", "/v0/openapi.json", True),
        ("auth", "/v0/browser/account/password/change", False),
        ("auth", "/o/authorize/", False),
        (None, "/v0/users/me/", False),
    ],
)
def test_what_is_let_through_is_named_per_host(host, path, through):
    request = SimpleNamespace(host=SimpleNamespace(name=host), path=path)

    assert let_through(request) is through


def test_a_request_no_host_was_resolved_for_is_not_let_through():
    assert let_through(SimpleNamespace(path="/v0/users/me/")) is False
    assert let_through(SimpleNamespace(host=None, path="/v0/users/me/")) is False
