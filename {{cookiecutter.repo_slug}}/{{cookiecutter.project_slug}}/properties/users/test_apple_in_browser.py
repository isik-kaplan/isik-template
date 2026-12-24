"""Android asks Apple in the browser. The token Apple posts is collected exactly once, by whoever holds the secret
its state was made from and the code the browser brought home, and only if it was asked for with that state."""

import json
from urllib.parse import parse_qs, urlsplit

import jwt
import pytest
from allauth.socialaccount.providers import registry
from allauth.socialaccount.providers.apple.provider import AppleProvider
from django.conf import settings
from django.core.cache import cache
from django.test import override_settings
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import auth_path
from apps.users.apple_in_browser import answers


HOST = {"HTTP_HOST": f"auth.{settings.PARENT_HOST}"}
APPLE = {"apple": {"APPS": [{"client_id": "web.id,app.id", "secret": "", "key": ""}]}}
APP_LINK = "#Intent;scheme={{ cookiecutter.project_slug }};package={{ cookiecutter.app_id }};end"

SECRETS = st.text(alphabet="abcdef0123456789-", min_size=1, max_size=72)
# Never a secret, a code or a digest that is drawn or made here.
OTHERS = st.text(alphabet="xyz", max_size=9).map(lambda ending: f"not {ending}")
DIGESTS = st.text(alphabet="abcXYZ019_-", min_size=43, max_size=43)
# A digest cut short, too long, or with something in it that would end the link early.
NEITHER = st.sampled_from(["", "a" * 42, "a" * 44, "a" * 42 + ";", "a" * 42 + "#", "a" * 43 + "\n"])


@pytest.fixture(autouse=True)
def _apple(settings, monkeypatch):
    registry.load()
    monkeypatch.setitem(registry.provider_map, AppleProvider.id, AppleProvider)
    settings.SOCIALACCOUNT_PROVIDERS = APPLE
    # Drawn answers come far faster than people do.
    settings.ACCOUNT_RATE_LIMITS = False


def _answer(client, posted):
    return client.post(auth_path("apple_answered"), posted, **HOST)


def _collect(client, body):
    path = auth_path("hand_over_apple_token")
    return client.post(path, json.dumps(body), content_type="application/json", **HOST)


def _told(response):
    link = response["Location"]
    assert (link[:15], link[-len(APP_LINK) :]) == ("intent://apple?", APP_LINK)
    return {name: value for name, (value,) in parse_qs(link[15 : -len(APP_LINK)]).items()}


@given(secret=SECRETS, wrong=st.sampled_from([None, "secret", "code", "nonce"]), other=OTHERS)
@example(secret="s", wrong=None, other="o" * 43)
@example(secret="s", wrong="secret", other="o" * 43)
@example(secret="s", wrong="code", other="o" * 43)
@example(secret="s", wrong="nonce", other="o" * 43)
def test_a_token_is_collected_once_and_only_by_the_secret_and_code_it_was_asked_with(client, db, secret, wrong, other):
    state = answers.digest_of(secret)
    token = jwt.encode({"nonce": other if wrong == "nonce" else state}, "k" * 32, algorithm="HS256")
    told = _told(_answer(client, {"state": state, "id_token": token}))
    assert told == {"state": state, "code": told["code"]}
    body = {"secret": secret, "code": told["code"]}
    if wrong in body:
        body[wrong] = other

    response = _collect(client, body)

    if wrong is None:
        assert (response.status_code, response.json()["data"]) == (200, {"id_token": token})
        assert _collect(client, body).status_code == 404
    else:
        assert response.status_code == 404


@given(token=st.sampled_from(["no token", "a.b.c"]))
def test_what_is_no_token_is_never_handed_over(client, db, token):
    told = _told(_answer(client, {"state": answers.digest_of("s"), "id_token": token}))

    assert _collect(client, {"secret": "s", "code": told["code"]}).status_code == 404


@given(state=DIGESTS, length=st.sampled_from([None, 0, 8193]), error=st.none() | st.text(alphabet="ab_&=#;"))
@example(state="s" * 43, length=None, error="user_cancelled_authorize")
@example(state="s" * 43, length=None, error=None)
@example(state="s" * 43, length=8193, error=None)
def test_without_a_token_the_app_is_told_only_whether_they_cancelled(client, db, state, length, error):
    posted = {"state": state}
    if length is not None:
        posted["id_token"] = "t" * length
    if error is not None:
        posted["error"] = error

    said = "cancelled" if error == "user_cancelled_authorize" else "failed"
    assert _told(_answer(client, posted)) == {"state": state, "error": said}


@given(state=DIGESTS | NEITHER)
@example(state="s" * 43)
@example(state="")
def test_apple_is_asked_with_and_answers_to_a_whole_state_alone(client, db, state):
    whole = answers.DIGEST.fullmatch(state) is not None
    asked = client.get(auth_path("ask_apple"), {"state": state}, **HOST)

    assert asked.status_code == (302 if whole else 400)
    if whole:
        query = parse_qs(urlsplit(asked["Location"]).query)
        assert asked["Location"].startswith("https://appleid.apple.com/auth/authorize?")
        assert (query["client_id"], query["state"], query["nonce"]) == (["web.id"], [state], [state])
    assert _answer(client, {"state": state}).status_code == (302 if whole else 400)


@given(set_up=st.booleans(), on=st.booleans())
@example(set_up=False, on=True)
@example(set_up=True, on=False)
@example(set_up=True, on=True)
def test_apple_is_asked_only_while_it_is_set_up_and_social_login_is_on(client, db, set_up, on):
    with override_settings(SOCIALACCOUNT_PROVIDERS=APPLE if set_up else {}, SOCIAL_LOGIN_ENABLED=on):
        asked = client.get(auth_path("ask_apple"), {"state": "s" * 43}, **HOST)

    assert asked.status_code == (302 if set_up and on else 404)


@given(late=st.booleans())
@example(late=True)
def test_of_two_collecting_at_once_only_the_one_that_deletes_it_has_it(late):
    state = answers.digest_of("s")
    token = jwt.encode({"nonce": state}, "k" * 32, algorithm="HS256")
    code = answers.keep(state, token)
    with pytest.MonkeyPatch.context() as patch:
        if late:
            patch.setattr(cache, "delete", lambda key: False)
        assert answers.collect("s", code) == (None if late else token)
