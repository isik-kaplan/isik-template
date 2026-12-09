from types import SimpleNamespace
{%- if cookiecutter.social_login != "excluded" %}
from urllib.parse import parse_qsl, urlsplit
{%- endif %}

import pytest
from allauth.account import app_settings as account_settings
{%- if cookiecutter.social_login != "excluded" %}
from allauth.account.internal.flows.login import AUTHENTICATION_METHODS_SESSION_KEY
from allauth.account.signals import authentication_step_completed
from allauth.socialaccount.models import SocialAccount, SocialLogin
from allauth.socialaccount.providers.github.provider import GitHubProvider
from allauth.socialaccount.providers.google.provider import GoogleProvider
{%- endif %}
from django.contrib.auth.models import AnonymousUser
from django.contrib.sessions.backends.db import SessionStore
from django.test import RequestFactory
{% if cookiecutter.social_login != "excluded" %}
from apps.users.models.user import User
{%- endif %}
from apps.users.reauthentication import proof
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.tests.conftest import OIDC_PROVIDER_ID
{%- endif %}
from conftest import give_authentication_records


NOW = 1_800_000_000.5
{%- if cookiecutter.social_login != "excluded" %}
ASKED_AT = 1_800_000_000
{%- endif %}


@pytest.fixture
def now(monkeypatch):
    monkeypatch.setattr(proof.time, "time", lambda: NOW)
    return NOW


def _request(user, records=(), **session):
    request = RequestFactory().get("/")
    request.user = user
    request.session = SessionStore()
    give_authentication_records(request.session, user, records)
    request.session.update(session)
    return request
{%- if cookiecutter.social_login != "excluded" %}


def _sociallogin(user, extra_data=None, asked_at=ASKED_AT):
    account = SocialAccount(provider=OIDC_PROVIDER_ID, uid="sub-1", extra_data=extra_data or {})
    sociallogin = SocialLogin(user=user, account=account)
    sociallogin.state = {"data": {proof.PROVING_KEY: True, proof.ASKED_AT_KEY: asked_at}, "next": "/auth/prove"}
    return sociallogin


def test_a_proving_state_says_so_and_when_it_asked_in_whole_seconds(now):
    assert proof.proving_state() == {proof.PROVING_KEY: True, proof.ASKED_AT_KEY: ASKED_AT}


@pytest.mark.parametrize(
    ("state", "proving"),
    [
        ({"data": {proof.PROVING_KEY: True}}, True),
        ({"data": {proof.PROVING_KEY: False}}, False),
        ({"data": {}}, False),
        ({"data": None}, False),
        ({}, False),
        (None, False),
    ],
)
def test_only_a_round_trip_that_asked_for_a_proof_is_one(state, proving):
    assert proof.is_proving(SimpleNamespace(state=state)) is proving


@pytest.mark.parametrize(
    ("declared", "proves"),
    [({"fresh_sign_in": True}, True), ({"fresh_sign_in": False}, False), ({}, False), (None, False)],
)
def test_only_a_provider_declared_able_to_can_prove_anything(declared, proves):
    assert proof.can_prove_with(SimpleNamespace(app=SimpleNamespace(settings=declared))) is proves


@pytest.mark.parametrize(
    ("extra_data", "expected"),
    [
        ({"id_token": {"auth_time": 10}, "userinfo": {"auth_time": 20}}, 10),
        ({"userinfo": {"auth_time": 20.5}}, 20.5),
        ({"id_token": {"sub": "x"}, "userinfo": {"auth_time": 20}}, 20),
        # Google's login is its id_token's claims, issuer and all; a userinfo answer at the top has no issuer.
        ({"iss": "https://accounts.google.com", "auth_time": 30}, 30),
        ({"auth_time": 30}, None),
        ({"id_token": {"auth_time": 10}, "iss": "https://accounts.google.com", "auth_time": 30}, 10),
        ({"id_token": {"auth_time": "10"}}, None),
        ({"id_token": {"auth_time": True}}, None),
        ({"id_token": "not claims"}, None),
        ({}, None),
        (None, None),
    ],
)
def test_when_the_provider_last_challenged_comes_from_auth_time(extra_data, expected):
    sociallogin = SimpleNamespace(account=SimpleNamespace(extra_data=extra_data))

    assert proof.authenticated_at_provider(sociallogin) == expected


@pytest.mark.django_db
def test_a_fresh_assertion_of_the_signed_in_person_is_recorded_as_a_proof(alice, now, logged):
    request = _request(alice)

    assert proof.record_a_fresh_assertion(request, _sociallogin(alice, {"id_token": {"auth_time": ASKED_AT}}))
    assert [(line["event"], line["user"], line["method"]) for line in logged] == [
        ("reauthentication.proved", str(alice.pk), "socialaccount")
    ]
    assert request.session[AUTHENTICATION_METHODS_SESSION_KEY] == [
        {"method": "socialaccount", "at": NOW, "reauthenticated": True, "provider": OIDC_PROVIDER_ID, "uid": "sub-1"}
    ]
    assert proof.has_proven_who_they_are(request)


@pytest.mark.django_db
@pytest.mark.parametrize(
    "extra_data",
    [{"id_token": {"auth_time": ASKED_AT - 1}}, {"id_token": {}}],
    ids=["challenged-before-we-asked", "no-auth-time"],
)
def test_an_assertion_that_cannot_be_held_to_a_fresh_challenge_proves_nothing(alice, now, extra_data):
    request = _request(alice)

    assert not proof.record_a_fresh_assertion(request, _sociallogin(alice, extra_data))
    assert request.session[AUTHENTICATION_METHODS_SESSION_KEY] == []


@pytest.mark.django_db
def test_somebody_elses_identity_proves_nothing(alice, now):
    mallory = User.objects.create_user(username="mallory", email="mallory@example.test")
    fresh = {"id_token": {"auth_time": ASKED_AT}}

    assert not proof.record_a_fresh_assertion(_request(alice), _sociallogin(mallory, fresh))
    assert not proof.record_a_fresh_assertion(_request(alice), _sociallogin(User(username="new"), fresh))
    assert not proof.record_a_fresh_assertion(_request(AnonymousUser()), _sociallogin(alice, fresh))


@pytest.mark.parametrize(("proved", "query"), [(True, {"proved": "1"}), (False, {"error": "reauthentication_failed"})])
def test_a_proving_round_trip_lands_back_where_it_started_saying_how_it_went(proved, query):
    sociallogin = SimpleNamespace(state={"next": "http://example.test/auth/prove?next=%2Fprofile"})

    url = urlsplit(proof.proof_outcome_url(sociallogin, proved))

    assert url.path == "/auth/prove"
    assert dict(parse_qsl(url.query)) == {"next": "/profile", **query}
{%- endif %}


@pytest.mark.parametrize(
    ("record", "challenge"),
    [
        ({"method": "password", "reauthenticated": True}, True),
        ({"method": "mfa", "reauthenticated": True}, True),
        ({"method": "socialaccount", "reauthenticated": True}, True),
        ({"method": "password"}, False),
        ({"method": "mfa"}, False),
        ({"method": "socialaccount"}, False),
        ({"method": "code"}, False),
        ({"method": "password_reset"}, False),
        ({"method": "password", "reauthenticated": False}, False),
    ],
)
def test_only_a_re_authentication_is_a_challenge_never_a_login(record, challenge):
    assert proof.is_a_challenge(record) is challenge


def _record(age, method="password", *, reauthenticated=True):
    return {"method": method, "at": NOW - age, "reauthenticated": reauthenticated}


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("records", "session", "proven"),
    [
        ([_record(0)], {}, True),
        ([_record(account_settings.REAUTHENTICATION_TIMEOUT - 1)], {}, True),
        ([_record(account_settings.REAUTHENTICATION_TIMEOUT)], {}, False),
        ([_record(0, reauthenticated=False)], {}, False),
        ([], {}, False),
        ([_record(10)], {proof.SPENT_AT_SESSION_KEY: NOW - 10}, False),
        ([_record(10)], {proof.SPENT_AT_SESSION_KEY: NOW - 11}, True),
        ([_record(0, reauthenticated=False), _record(5)], {}, True),
    ],
    ids=[
        "just-now",
        "inside-the-timeout",
        "at-the-timeout",
        "a-login",
        "nothing",
        "spent",
        "after-the-last-spend",
        "any-record-will-do",
    ],
)
def test_a_proof_is_an_unspent_challenge_younger_than_the_timeout(alice, now, records, session, proven):
    assert proof.has_proven_who_they_are(_request(alice, records, **session)) is proven


def test_nobody_signed_in_has_proven_anything():
    assert not proof.has_proven_who_they_are(_request(AnonymousUser(), [_record(0)]))
    assert not proof.has_proven_who_they_are(SimpleNamespace())


@pytest.mark.django_db
def test_spending_the_proof_makes_every_earlier_record_stop_counting(alice, now, logged):
    request = _request(alice, [_record(0)])

    proof.spend_the_proof(request, "an_act")

    assert request.session[proof.SPENT_AT_SESSION_KEY] == NOW
    assert not proof.has_proven_who_they_are(request)
    assert [(line["event"], line["user"], line["act"]) for line in logged] == [
        ("reauthentication.spent", str(alice.pk), "an_act")
    ]


@pytest.mark.django_db
def test_somebody_with_a_password_proves_with_it(alice{% if cookiecutter.social_login != "excluded" %}, providers{% endif %}):
    assert proof.ways_to_prove(_request(alice)) == [{"id": "reauthenticate"}]
{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.django_db
def test_somebody_with_no_password_proves_at_their_provider_or_sets_one_by_email(alice, providers):
    alice.set_unusable_password()
    alice.save()
    SocialAccount.objects.create(user=alice, provider=OIDC_PROVIDER_ID, uid="sub-1")
    SocialAccount.objects.create(user=alice, provider=GitHubProvider.id, uid="2")
    SocialAccount.objects.create(user=alice, provider=GoogleProvider.id, uid="3")

    assert proof.ways_to_prove(_request(alice)) == [
        {
            "id": proof.PROVIDER_FLOW,
            "providers": [{"id": OIDC_PROVIDER_ID, "name": "Test IdP"}, {"id": GoogleProvider.id, "name": "Google"}],
        },
        {"id": proof.SET_PASSWORD_BY_EMAIL_FLOW, "email": "alice@example.test"},
    ]


@pytest.mark.django_db
@pytest.mark.django_db
def test_a_provider_proof_tells_allauth_whose_challenge_it_was(alice, now):
    seen = []

    def receiver(sender, user, method, **kwargs):
        seen.append((sender, user, method))

    authentication_step_completed.connect(receiver)
    try:
        proof.record_a_fresh_assertion(_request(alice), _sociallogin(alice, {"id_token": {"auth_time": ASKED_AT}}))
    finally:
        authentication_step_completed.disconnect(receiver)

    assert seen == [(User, alice, "socialaccount")]
{%- endif %}
