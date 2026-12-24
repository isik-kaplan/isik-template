import json

import pytest
from allauth.socialaccount.models import SocialAccount, SocialApp
from allauth.socialaccount.providers import registry
from allauth.socialaccount.providers.apple.provider import AppleProvider
from allauth.socialaccount.providers.apple.views import AppleOAuth2Adapter
from allauth.socialaccount.providers.google import views as google_views
from allauth.socialaccount.providers.google.provider import GoogleProvider
from django.conf import settings

from apps.common.links import auth_path
from apps.users.reauthentication import proof
from apps.users.reauthentication.views import ask_to_prove_with_provider_token
from apps.users.tests.conftest import PASSWORD


ASKED_AT = 1_800_000_000
HOST = {"HTTP_HOST": f"auth.{settings.PARENT_HOST}"}


def _post(client, name, body, token=None):
    headers = {**HOST, **({"HTTP_X_SESSION_TOKEN": token} if token else {})}
    return client.post(auth_path(name), json.dumps(body), content_type="application/json", **headers)


@pytest.fixture
def apple(settings, providers, monkeypatch):
    """Apple registered beside the others; the token its sheet hands back is whatever `claims` holds."""
    monkeypatch.setitem(registry.provider_map, AppleProvider.id, AppleProvider)
    settings.SOCIALACCOUNT_PROVIDERS["apple"] = {"APPS": [{"client_id": "web.id,app.id", "secret": "", "key": ""}]}
    claims = {"iss": "https://appleid.apple.com", "aud": "app.id", "sub": "a-1", "auth_time": ASKED_AT + 5}
    monkeypatch.setattr(AppleOAuth2Adapter, "get_verified_identity_data", lambda provider, id_token: dict(claims))
    return claims


@pytest.fixture
def phone(client, alice, apple, monkeypatch):
    """Alice signed in on the app, with Apple linked."""
    SocialAccount.objects.create(user=alice, provider=AppleProvider.id, uid="a-1")
    monkeypatch.setattr(ask_to_prove_with_provider_token.time, "time", lambda: ASKED_AT + 0.5)
    login = _post(client, "headless:app:account:login", {"email": alice.email, "password": PASSWORD})
    return login.json()["meta"]["session_token"]


def _ask(client, phone):
    response = _post(client, "ask_to_prove_with_provider_token", {}, phone)
    assert response.status_code == 200
    return response.json()["data"]["nonce"]


def _prove(client, phone, provider=AppleProvider.id):
    # As the app sends it: Apple's sheet names no client.
    body = {"provider": provider, "process": "login", "token": {"id_token": "a-token"}}
    return _post(client, "prove_with_provider_token", body, phone)


def _add_email(client, phone):
    return _post(client, "headless:app:account:manage_email", {"email": "second@example.test"}, phone)


@pytest.mark.django_db
def test_a_fresh_token_carrying_the_nonce_proves_it_for_the_next_act(client, phone, apple):
    apple["nonce"] = _ask(client, phone)

    proved = _prove(client, phone)

    assert proved.status_code == 200, proved.json()
    assert _add_email(client, phone).status_code == 200


@pytest.mark.django_db
@pytest.mark.parametrize(
    "spoil",
    [
        pytest.param({"nonce": "another"}, id="another nonce"),
        pytest.param({"auth_time": ASKED_AT - 1}, id="signed in before it was asked"),
        pytest.param({"auth_time": None}, id="no auth_time"),
        pytest.param({"sub": "a-2"}, id="an account not linked"),
        pytest.param({"aud": "web.id"}, id="signed in in a browser"),
        pytest.param({"aud": None}, id="for nobody"),
    ],
)
def test_a_token_that_cannot_vouch_for_them_now_proves_nothing(client, phone, apple, spoil):
    apple["nonce"] = _ask(client, phone)
    apple.update(spoil)

    refused = _prove(client, phone)

    assert refused.status_code == 400
    message = "That sign-in could not confirm it is you. Try again."
    assert refused.json()["errors"] == [{"code": "reauthentication_failed", "message": message}]
    assert _add_email(client, phone).status_code == 401


@pytest.mark.django_db
def test_each_ask_gets_a_nonce_of_its_own_nobody_could_guess(client, phone):
    first, second = _ask(client, phone), _ask(client, phone)

    # 32 random bytes, in URL-safe base64.
    assert (len(first), len(second)) == (43, 43)
    assert first != second


@pytest.mark.django_db
def test_a_nonce_answers_one_try(client, phone, apple):
    apple["nonce"] = _ask(client, phone)
    apple["auth_time"] = ASKED_AT - 1
    _prove(client, phone)
    apple["auth_time"] = ASKED_AT + 5

    assert _prove(client, phone).status_code == 400


@pytest.mark.django_db
def test_no_nonce_asked_for_proves_nothing(client, phone, apple):
    apple["nonce"] = None

    assert _prove(client, phone).status_code == 400


@pytest.mark.django_db
def test_a_google_token_proves_nothing_on_the_phone(client, alice, phone, monkeypatch):
    SocialAccount.objects.create(user=alice, provider=GoogleProvider.id, uid="g-1")
    nonce = _ask(client, phone)
    claims = {"iss": "https://accounts.google.com", "sub": "g-1", "auth_time": ASKED_AT + 5, "nonce": nonce}
    monkeypatch.setattr(google_views, "_verify_and_decode", lambda app, credential: claims)
    body = {"provider": GoogleProvider.id, "process": "login", "token": {"id_token": "t", "client_id": "client"}}

    assert _post(client, "prove_with_provider_token", body, phone).status_code == 400


@pytest.mark.django_db
def test_somebody_signed_out_is_asked_to_sign_in(client):
    assert _post(client, "ask_to_prove_with_provider_token", {}).status_code == 401


@pytest.mark.django_db
def test_the_phone_is_offered_apple_and_only_apple(alice, apple, rf):
    for provider, uid in ((AppleProvider.id, "a-1"), (GoogleProvider.id, "g-1")):
        SocialAccount.objects.create(user=alice, provider=provider, uid=uid)
    request = rf.get("/")
    request.user = alice

    flows = {flow["id"]: flow for flow in proof.ways_to_prove(request)}

    assert flows[proof.PROVIDER_TOKEN_FLOW]["providers"] == [{"id": "apple", "name": "Apple"}]
    assert [provider["id"] for provider in flows[proof.PROVIDER_FLOW]["providers"]] == ["google"]


@pytest.mark.django_db
def test_an_id_alone_could_be_the_browsers_so_it_is_neither_offered_nor_taken(
    client, alice, phone, apple, rf, settings
):
    settings.SOCIALACCOUNT_PROVIDERS["apple"] = {"APPS": [{"client_id": "app.id", "secret": "", "key": ""}]}
    apple["nonce"] = _ask(client, phone)
    request = rf.get("/")
    request.user = alice

    assert proof.PROVIDER_TOKEN_FLOW not in {flow["id"] for flow in proof.ways_to_prove(request)}
    assert _prove(client, phone).status_code == 400


@pytest.mark.django_db
def test_the_app_signs_in_with_apples_token_as_its_sheet_hands_it_over(client, alice, apple):
    SocialAccount.objects.create(user=alice, provider=AppleProvider.id, uid="a-1")
    body = {"provider": "apple", "process": "login", "token": {"id_token": "a-token"}}

    response = _post(client, "headless:app:socialaccount:provider_token", body)

    assert response.status_code == 200, response.json()
    assert response.json()["data"]["user"]["email"] == alice.email


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("provider", "token", "code"),
    [
        pytest.param("apple", {"id_token": "t", "client_id": "another"}, "invalid_token", id="another client named"),
        pytest.param("apple", "t", "invalid_token", id="no token object"),
        pytest.param("google", {"id_token": "t"}, "client_id_required", id="another provider names none"),
    ],
)
def test_only_an_apple_token_naming_no_client_is_filled_in(client, apple, provider, token, code):
    body = {"provider": provider, "process": "login", "token": token}

    response = _post(client, "headless:app:socialaccount:provider_token", body)

    assert response.status_code == 400
    assert response.json()["errors"][0]["code"] == code


@pytest.mark.django_db
def test_an_apple_token_is_refused_where_apple_is_not_set_up(client, apple, settings):
    del settings.SOCIALACCOUNT_PROVIDERS["apple"]
    body = {"provider": "apple", "process": "login", "token": {"id_token": "t"}}

    response = _post(client, "headless:app:socialaccount:provider_token", body)

    assert response.status_code == 400
    assert response.json()["errors"][0]["code"] == "client_id_required"


@pytest.mark.django_db
def test_an_app_kept_for_another_site_is_not_taken_for_this_ones(client, alice, apple):
    SocialAccount.objects.create(user=alice, provider=AppleProvider.id, uid="a-1")
    SocialApp.objects.create(provider="apple", name="Elsewhere", client_id="elsewhere")
    body = {"provider": "apple", "process": "login", "token": {"id_token": "a-token"}}

    assert _post(client, "headless:app:socialaccount:provider_token", body).status_code == 200


@pytest.mark.django_db
def test_the_served_specification_lists_both_steps(client):
    paths = client.get("/v0/openapi.json", **HOST).json()["paths"]

    assert {auth_path("ask_to_prove_with_provider_token"), auth_path("prove_with_provider_token")} <= paths.keys()
