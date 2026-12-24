"""The app signs in with a token, whose session is its own: what guards a serious act must read that one."""

import json

import pytest
from django.conf import settings
from django.contrib.sessions.backends.db import SessionStore
from django.test import Client

from apps.common.links import api_path, auth_path
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models.user import User
from apps.users.reauthentication.proof import {% if cookiecutter.data_export != "excluded" %}SPENT_AT_SESSION_KEY, {% endif %}spend_the_proof
from apps.users.sign_in_session import session_of
from apps.users.tests.conftest import PASSWORD


HOST = {"HTTP_HOST": f"auth.{settings.PARENT_HOST}"}
DELETION = api_path("users:account-deletion")
ME = "/v0/users/me/"


def _post(name, data, token=None):
    headers = {"HTTP_X_SESSION_TOKEN": token} if token else {}
    # A client of its own each time, so no cookie ever stands in for the token.
    return Client().post(
        auth_path(f"headless:app:account:{name}"), json.dumps(data), content_type="application/json", **HOST, **headers
    )


def _signed_in(user):
    return _post("login", {"email": user.email, "password": PASSWORD}).json()["meta"]["session_token"]


def _prove(token):
    assert _post("reauthenticate", {"password": PASSWORD}, token).status_code == 200


def _delete(token):
    return Client().post(DELETION, HTTP_X_SESSION_TOKEN=token)


@pytest.mark.django_db
def test_somebody_who_proves_it_in_the_app_deletes_their_account_there(alice):
    token = _signed_in(alice)
    refused = _delete(token)
    assert (refused.status_code, refused["X-Reauthentication-Required"]) == (403, "1")

    _prove(token)

    assert _delete(token).status_code == 202
    assert User.objects.get(pk=alice.pk).deletes_at is not None
    # Asking signed them out everywhere: keeping count of the proof doesn't bring the sign-in back.
    assert Client().get(ME, HTTP_X_SESSION_TOKEN=token).status_code == 403


@pytest.mark.django_db
def test_an_act_that_ended_the_sign_in_itself_is_no_error(alice, rf):
    token = _signed_in(alice)
    request = rf.post("/")
    request.user, request.auth, request.session = alice, SessionStore(token), SessionStore()
    # Read before the act, as signing the request in does.
    assert request.auth["_auth_user_id"]
    SessionStore(token).delete()

    spend_the_proof(request, "act")

    assert not SessionStore().exists(token)


def test_without_a_token_the_session_is_the_browsers_or_none(rf):
    request = rf.get("/")
    assert session_of(request) is None

    request.session = SessionStore()
    assert session_of(request) is request.session


@pytest.mark.django_db
def test_a_proof_in_one_sign_in_is_none_in_another(alice):
    here, elsewhere = _signed_in(alice), _signed_in(alice)

    _prove(here)

    assert _delete(elsewhere).status_code == 403
{%- if cookiecutter.data_export != "excluded" %}


@pytest.mark.django_db
def test_a_proof_buys_one_act(alice):
    token = _signed_in(alice)
    _prove(token)

    assert Client().post(api_path("exports:data-export-standing"), HTTP_X_SESSION_TOKEN=token).status_code == 202

    assert SPENT_AT_SESSION_KEY in SessionStore(token)
    assert _delete(token).status_code == 403
    _prove(token)
    assert _delete(token).status_code == 202
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_support_signed_in_as_them_is_refused_by_its_sessions_key_as_by_its_cookie(alice):
    token = _signed_in(alice)
    _prove(token)
    session = SessionStore(token)
    session[IMPERSONATOR_SESSION_KEY] = "somebody from support"
    session.save()

    refused = _delete(token)

    assert (refused.status_code, refused.json()["code"]) == (403, "impersonating")
    assert User.objects.get(pk=alice.pk).deletes_at is None
{%- if cookiecutter.data_export != "excluded" %}
    assert Client().get(api_path("exports:data-export-standing"), HTTP_X_SESSION_TOKEN=token).status_code == 403
{%- endif %}
{%- endif %}
