"""On the phone, Apple's own sheet proves it is them exactly when its token is for an account they linked, carries
the nonce asked for, is the app's own rather than a browser's, and was signed in after asking; and Apple is the only
provider the phone is offered, while the app has an id of its own."""

import json
from types import SimpleNamespace

import pytest
from allauth.socialaccount.models import SocialAccount
from allauth.socialaccount.providers import registry
from allauth.socialaccount.providers.apple.provider import AppleProvider
from allauth.socialaccount.providers.apple.views import AppleOAuth2Adapter
from allauth.socialaccount.providers.github.provider import GitHubProvider
from allauth.socialaccount.providers.google.provider import GoogleProvider
from django.conf import settings
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import auth_path
from apps.users.models.user import User
from apps.users.reauthentication import proof
from apps.users.reauthentication.views import ask_to_prove_with_provider_token


ASKED_AT = 1_800_000_000
HOST = {"HTTP_HOST": f"auth.{settings.PARENT_HOST}"}
PROVIDERS = [AppleProvider, GoogleProvider, GitHubProvider]


@pytest.fixture
def apple(settings, monkeypatch):
    """Apple, Google and GitHub registered by hand; Apple's sheet hands back whatever `claims` holds."""
    registry.load()
    for provider_class in PROVIDERS:
        monkeypatch.setitem(registry.provider_map, provider_class.id, provider_class)
    app = {"client_id": "app", "secret": "", "key": ""}
    settings.SOCIALACCOUNT_PROVIDERS = {
        "apple": {"APPS": [{**app, "client_id": "web,app"}]},
        "google": {"APPS": [{**app, "settings": {"fresh_sign_in": True}}]},
        "github": {"APPS": [app]},
    }
    claims = {}
    # Asked at a whole second, so a draw a second either side of it is told apart.
    monkeypatch.setattr(ask_to_prove_with_provider_token.time, "time", lambda: ASKED_AT + 0.5)
    monkeypatch.setattr(AppleOAuth2Adapter, "get_verified_identity_data", lambda provider, id_token: dict(claims))
    return claims


def _post(client, name, body, token=None):
    headers = {**HOST, **({"HTTP_X_SESSION_TOKEN": token} if token else {})}
    return client.post(auth_path(name), json.dumps(body), content_type="application/json", **headers)


@given(
    linked=st.sets(st.sampled_from([provider.id for provider in PROVIDERS])), ids=st.sampled_from(["web,app", "app"])
)
@example(linked={"apple"}, ids="web,app")
@example(linked={"apple"}, ids="app")
@example(linked={"google"}, ids="web,app")
def test_the_phone_is_offered_apple_alone_and_only_where_it_is_linked(db, apple, settings, linked, ids):
    settings.SOCIALACCOUNT_PROVIDERS["apple"]["APPS"][0]["client_id"] = ids
    with transaction.atomic():
        user = User.objects.create_user(email="linked@example.test")
        for provider in linked:
            SocialAccount.objects.create(user=user, provider=provider, uid=f"{provider}-1")
        flows = {flow["id"]: flow for flow in proof.ways_to_prove(SimpleNamespace(user=user))}
        transaction.set_rollback(True)

    phone = flows.get(proof.PROVIDER_TOKEN_FLOW)
    offered = {"id": proof.PROVIDER_TOKEN_FLOW, "providers": [{"id": "apple", "name": "Apple"}]}
    assert phone == (offered if "apple" in linked and ids == "web,app" else None)


@given(
    same_nonce=st.booleans(),
    signed_in=st.integers(-5, 5),
    has_auth_time=st.booleans(),
    linked=st.booleans(),
    # The sheet names no client; one named must be the one configured.
    named=st.sampled_from([{}, {"client_id": "web,app"}]),
    audience=st.sampled_from(["app", "web"]),
)
@example(same_nonce=True, signed_in=0, has_auth_time=True, linked=True, named={}, audience="app")
@example(same_nonce=True, signed_in=-1, has_auth_time=True, linked=True, named={}, audience="app")
# A browser's token, right in every other way.
@example(same_nonce=True, signed_in=1, has_auth_time=True, linked=True, named={}, audience="web")
def test_apple_proves_it_exactly_for_a_fresh_token_carrying_the_nonce_of_an_account_they_linked(
    client, db, apple, same_nonce, signed_in, has_auth_time, linked, named, audience
):
    with transaction.atomic():
        user = User.objects.create_user(email="apple@example.test")
        SocialAccount.objects.create(user=user, provider=AppleProvider.id, uid="a-1")
        # A signed-in session's key is what the app sends as its token.
        client.force_login(user)
        token = client.session.session_key
        nonce = _post(client, "ask_to_prove_with_provider_token", {}, token).json()["data"]["nonce"]
        apple.clear()
        apple.update({"iss": "https://appleid.apple.com", "sub": "a-1" if linked else "a-2", "aud": audience})
        apple["nonce"] = nonce if same_nonce else "another"
        if has_auth_time:
            apple["auth_time"] = ASKED_AT + signed_in
        body = {"provider": "apple", "process": "login", "token": {"id_token": "t", **named}}

        response = _post(client, "prove_with_provider_token", body, token)

        # Whole seconds both: signed in the second it was asked for counts, one before does not.
        fresh = has_auth_time and signed_in >= 0
        assert response.status_code == (200 if same_nonce and fresh and linked and audience == "app" else 400)
        transaction.set_rollback(True)
    client.logout()


@given(set_up=st.booleans())
@example(set_up=False)
def test_an_apple_token_needs_apple_set_up(client, db, apple, settings, set_up):
    apps = {"apple": {"APPS": [{"client_id": "app", "secret": "", "key": ""}]}} if set_up else {}
    settings.SOCIALACCOUNT_PROVIDERS = apps
    apple.clear()
    apple.update({"iss": "https://appleid.apple.com", "sub": "a-9"})
    with transaction.atomic():
        body = {"provider": "apple", "process": "login", "token": {"id_token": "t"}}
        response = _post(client, "headless:app:socialaccount:provider_token", body)
        transaction.set_rollback(True)
    # Nobody has it linked, so set up it goes on to a signup, never a refusal of the token itself.
    assert (response.status_code == 400) is not set_up
