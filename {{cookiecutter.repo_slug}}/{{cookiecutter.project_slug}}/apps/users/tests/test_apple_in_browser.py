import json
from urllib.parse import parse_qs, parse_qsl, urlsplit

import jwt
import pytest
from allauth.socialaccount.models import SocialAccount, SocialApp
from allauth.socialaccount.providers import registry
from allauth.socialaccount.providers.apple.provider import AppleProvider
from allauth.socialaccount.providers.apple.views import AppleOAuth2Adapter
from django.conf import settings
from django.core.cache import cache
from django.test import Client

from apps.common.links import auth_path
from apps.users.apple_in_browser import answers


HOST = {"HTTP_HOST": f"auth.{settings.PARENT_HOST}"}
SECRET = "the-app-keeps-this"
# The digest the app makes of it, worked out apart from the code under test.
STATE = "eWBlVqx4_r1krIW6xOP53q4mufN6ZFr6LP5EoqLd79s"
APP_LINK = "#Intent;scheme={{ cookiecutter.project_slug }};package={{ cookiecutter.app_id }};end"


@pytest.fixture(autouse=True)
def apple(settings, monkeypatch):
    registry.load()
    monkeypatch.setitem(registry.provider_map, AppleProvider.id, AppleProvider)
    settings.SOCIALACCOUNT_PROVIDERS = {"apple": {"APPS": [{"client_id": "web.id,app.id", "secret": "", "key": ""}]}}


@pytest.fixture(autouse=True)
def _nothing_kept():
    cache.clear()
    yield
    cache.clear()


def _token(**claims):
    return jwt.encode({"sub": "a-1", "nonce": STATE, **claims}, "k" * 32, algorithm="HS256")


def _ask(client, **asked):
    return client.get(auth_path("ask_apple"), asked, **HOST)


def _answer(client, **posted):
    return client.post(auth_path("apple_answered"), posted, **HOST)


def _collect(client, **body):
    body = json.dumps({"secret": SECRET, **body})
    return client.post(auth_path("hand_over_apple_token"), body, content_type="application/json", **HOST)


def _brought_home(response):
    """What the app is told, off a link only this app's package is handed."""
    assert response.status_code == 302
    link = response["Location"]
    assert link.startswith("intent://apple?")
    assert link.endswith(APP_LINK)
    return parse_qsl(link.removeprefix("intent://apple?").removesuffix(APP_LINK))


def _code(client, token):
    (state, (name, code)) = _brought_home(_answer(client, state=STATE, id_token=token))
    assert (state, name) == (("state", STATE), "code")
    return code


@pytest.mark.django_db
def test_the_browser_is_sent_to_apple_asking_it_to_post_its_answer_back_here(client):
    response = _ask(client, state=STATE)

    assert response.status_code == 302
    page = urlsplit(response["Location"])
    assert f"{page.scheme}://{page.netloc}{page.path}" == "https://appleid.apple.com/auth/authorize"
    assert "response_type=code%20id_token" in page.query
    assert parse_qs(page.query) == {
        "client_id": ["web.id"],
        "redirect_uri": [f"http://{HOST['HTTP_HOST']}/v0/app/auth/provider/apple/answer"],
        "response_type": ["code id_token"],
        "response_mode": ["form_post"],
        "scope": ["email"],
        "state": [STATE],
        "nonce": [STATE],
    }


@pytest.mark.django_db
@pytest.mark.parametrize("asked", [{}, {"state": STATE[1:]}, {"state": STATE + "n"}])
def test_nothing_is_asked_of_apple_without_a_whole_state(client, asked):
    assert _ask(client, **asked).status_code == 400


@pytest.mark.django_db
def test_the_token_is_collected_with_the_secret_and_the_code_and_only_once(client):
    token = _token()
    response = _answer(client, state=STATE, id_token=token)
    code = dict(_brought_home(response))["code"]

    assert token not in response["Location"]
    assert len(code) == 43
    first, second = _collect(client, code=code), _collect(client, code=code)
    assert (first.status_code, first.json()) == (200, {"status": 200, "data": {"id_token": token}})
    assert (second.status_code, second.json()) == (404, {"status": 404})


@pytest.mark.django_db
@pytest.mark.parametrize("wrong", [{"secret": "another"}, {"code": "c" * 43}])
def test_either_one_wrong_collects_nothing(client, wrong):
    code = _code(client, _token())

    response = _collect(client, **{"code": code, **wrong})

    assert (response.status_code, response.json()) == (404, {"status": 404})


@pytest.mark.django_db
@pytest.mark.parametrize("token", ["not a token", _token(nonce=None), _token(nonce="m" * 43)])
def test_what_is_no_token_or_was_asked_for_with_another_nonce_is_not_handed_over(client, token):
    assert _collect(client, code=_code(client, token)).status_code == 404


@pytest.mark.django_db
def test_two_answers_to_one_state_do_not_overwrite_each_other(client):
    mine, theirs = _token(), _token(sub="a-2")
    first, second = _code(client, mine), _code(client, theirs)

    assert first != second
    assert _collect(client, code=first).json()["data"]["id_token"] == mine
    assert _collect(client, code=second).json()["data"]["id_token"] == theirs


def test_of_two_collecting_at_once_only_the_one_that_deletes_it_has_it(monkeypatch):
    code = answers.keep(STATE, _token())
    monkeypatch.setattr(answers.cache, "delete", lambda key: False)

    assert answers.collect(SECRET, code) is None


def test_a_token_is_kept_two_minutes_under_a_key_that_gives_nothing_away(monkeypatch):
    kept = []
    monkeypatch.setattr(answers.cache, "set", lambda *args: kept.append(args))

    code = answers.keep(STATE, "a-token")

    assert kept == [(f"apple_in_browser:{answers.digest_of(f'{STATE}:{code}')}", "a-token", 120)]


def test_the_state_is_the_apps_own_digest_of_its_secret():
    assert answers.digest_of(SECRET) == STATE


@pytest.mark.django_db
@pytest.mark.parametrize("missing", ["secret", "code"])
def test_a_missing_part_is_refused_by_name(client, missing):
    response = _collect(client, **{"code": "c", missing: ""})

    assert response.status_code == 400
    assert response.json()["errors"] == [{"message": "This field is required.", "code": "required", "param": missing}]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("posted", "error"),
    [
        pytest.param({"error": "user_cancelled_authorize"}, "cancelled", id="they closed Apple's page"),
        pytest.param({"error": "&code=mine#Intent;package=evil"}, "failed", id="another error, not passed on"),
        pytest.param({}, "failed", id="neither a token nor an error"),
        pytest.param({"id_token": ""}, "failed", id="an empty token"),
        pytest.param({"id_token": "t" * 8193}, "failed", id="too long for a token"),
    ],
)
def test_without_a_token_the_browser_still_goes_home_saying_so(client, posted, error):
    assert _brought_home(_answer(client, state=STATE, **posted)) == [("state", STATE), ("error", error)]


@pytest.mark.django_db
def test_the_longest_token_allowed_is_kept(client):
    assert len(_code(client, "t" * 8192)) == 43


@pytest.mark.django_db
@pytest.mark.parametrize("state", [{}, {"state": STATE + "#Intent;package=evil;end"}])
def test_an_answer_to_no_state_of_ours_goes_nowhere(client, state):
    assert _answer(client, id_token=_token(), **state).status_code == 400


@pytest.mark.django_db
def test_apples_page_posts_without_a_csrf_token():
    client = Client(enforce_csrf_checks=True)

    assert _brought_home(_answer(client, state=STATE)) == [("state", STATE), ("error", "failed")]


@pytest.mark.django_db
def test_answers_are_limited_as_sign_ins_are(client, settings):
    settings.ACCOUNT_RATE_LIMITS = {"login": "1/m/ip"}

    assert [_answer(client, state=STATE).status_code for _ in range(2)] == [302, 429]


def _statuses(client):
    return [
        _ask(client, state=STATE).status_code,
        _answer(client, state=STATE, id_token=_token()).status_code,
        _collect(client, code="c").status_code,
    ]


@pytest.mark.django_db
def test_nothing_is_asked_or_kept_where_apple_is_not_set_up(client, settings):
    settings.SOCIALACCOUNT_PROVIDERS = {}

    assert _statuses(client) == [404, 404, 404]


@pytest.mark.django_db
def test_another_provider_or_another_sites_apple_does_not_stand_in_for_it(client, settings):
    settings.SOCIALACCOUNT_PROVIDERS = {"google": {"APPS": [{"client_id": "g", "secret": "", "key": ""}]}}
    SocialApp.objects.create(provider="apple", name="Apple", client_id="elsewhere")

    assert _statuses(client) == [404, 404, 404]


@pytest.mark.django_db
def test_every_step_is_gone_while_social_login_is_off(client, social_login_off):
    # Collecting without a code is a 400 while it is on.
    assert _collect(client).status_code == 404
    assert _statuses(client) == [404, 404, 404]


@pytest.mark.django_db
def test_the_token_collected_signs_them_in(client, alice, monkeypatch):
    SocialAccount.objects.create(user=alice, provider=AppleProvider.id, uid="a-1")
    claims = {"iss": "https://appleid.apple.com", "sub": "a-1"}
    monkeypatch.setattr(AppleOAuth2Adapter, "get_verified_identity_data", lambda provider, id_token: dict(claims))
    token = _collect(client, code=_code(client, _token())).json()["data"]
    body = json.dumps({"provider": "apple", "process": "login", "token": token})

    path = auth_path("headless:app:socialaccount:provider_token")
    response = client.post(path, body, content_type="application/json", **HOST)

    assert response.status_code == 200, response.json()
    assert response.json()["data"]["user"]["email"] == alice.email


@pytest.mark.django_db
def test_the_served_specification_lists_the_step_the_app_calls(client):
    paths = client.get("/v0/openapi.json", **HOST).json()["paths"]

    assert list(paths[auth_path("hand_over_apple_token")]) == ["post"]
