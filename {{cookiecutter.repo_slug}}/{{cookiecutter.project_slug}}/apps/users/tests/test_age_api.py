"""An account that owes a birth date opens nothing but the question, and answering too young deletes all of it."""

from datetime import timedelta
from importlib import import_module
from types import SimpleNamespace

import pytest
from allauth.account.models import EmailAddress
from allauth.usersessions.models import UserSession
from django.conf import settings as project
from django.contrib.sessions.models import Session
from django.core import mail
from django.test import Client
from django.utils import timezone
from isik.django.apps.accounts.deletion import delete_account
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
from rest_framework.exceptions import PermissionDenied
{%- endif %}

from apps.common.links import api_path
from apps.users.age_gate import let_through
from apps.users.deletion import DELETION_BACKENDS
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY, REFUSED_MESSAGE
{%- endif %}
from apps.users.models.user import User
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
from apps.users.token_pause import refuse_a_paused_token
{%- endif %}


AUTH_HOST = f"auth.{project.PARENT_HOST}"
ANSWER = api_path("users:users-age-answer")
STORE = api_path("users:users-age-store")
# Any signed-in person reads their settings, so a 200 here is the gate letting them through.
SETTINGS = api_path("features:settings-list")
HELD = {"detail": "Enter your date of birth to go on.", "code": "age_required"}


@pytest.fixture
def thirteen(settings):
    settings.MINIMUM_AGE = 13


def _asked(person, days=0):
    day = timezone.localdate() + timedelta(days=days)
    User.objects.filter(pk=person.pk).update(age_asked_from=day)
    return day


def _aged(person, days):
    """As if made that long ago; a trigger refuses it otherwise."""
    import pgtrigger

    with pgtrigger.ignore():
        User.objects.filter(pk=person.pk).update(created_at=timezone.now() - timedelta(days=days))


def _through(response):
    return response.status_code == 200 and "X-Age-Required" not in response


def _refused(response):
    return response.status_code == 403 and response["X-Age-Required"] == "1" and response.json() == HELD


def _answer(client, birth_date, **more):
    return client.post(ANSWER, {"birth_date": birth_date, **more}, content_type="application/json")


def _session_user(client):
    return client.get("/v0/browser/auth/session", HTTP_HOST=AUTH_HOST).json()["data"]["user"]


def _age_due(client):
    return _session_user(client).get("age_due")


def _years_ago(years):
    today = timezone.localdate()
    return today.replace(year=today.year - years, day=min(today.day, 28)).isoformat()


@pytest.mark.django_db
def test_only_the_question_answers_until_it_is(client, signed_in, thirteen, logged):
    _asked(signed_in)

    assert client.get("/v0/users/me/").status_code == 200
    # What the clients send them to the question by.
    assert _age_due(client) == "now"
    assert _refused(client.get(SETTINGS))
    assert _refused(client.get("/v0/browser/account/email", HTTP_HOST=AUTH_HOST))
    assert client.get("/v0/browser/auth/session", HTTP_HOST=AUTH_HOST).status_code == 200
    assert ("age.demanded", str(signed_in.pk), SETTINGS) in [
        (line["event"], line.get("user"), line.get("path")) for line in logged
    ]

    assert _answer(client, _years_ago(20)).json() == {"account_kept": True}

    signed_in.refresh_from_db()
    assert (signed_in.age_checked_on, signed_in.age_checked_against, signed_in.age_asked_from) == (
        timezone.localdate(),
        13,
        None,
    )
    # allauth drops an empty field.
    assert _age_due(client) is None
    assert _through(client.get(SETTINGS))


@pytest.mark.django_db
def test_before_the_day_they_are_told_and_not_held_and_may_answer(client, signed_in, thirteen):
    day = _asked(signed_in, days=5)

    assert _age_due(client) == day.isoformat()
    assert _through(client.get(SETTINGS))
    assert _answer(client, _years_ago(20)).json() == {"account_kept": True}
    signed_in.refresh_from_db()
    assert signed_in.age_asked_from is None


@pytest.mark.django_db
def test_the_gate_comes_before_the_second_factors(client, signed_in, thirteen, settings):
    settings.MFA_REQUIRED = "everyone"
    _asked(signed_in)

    assert _refused(client.get(SETTINGS))


@pytest.mark.django_db
def test_the_app_is_held_by_its_session_token_too(client, signed_in, thirteen):
    _asked(signed_in)

    assert _refused(Client().get(SETTINGS, HTTP_X_SESSION_TOKEN=client.session.session_key))


@pytest.mark.django_db
def test_nobody_else_is_held(client, alice, thirteen):
    anonymous = client.get(SETTINGS)
    assert anonymous.status_code in (401, 403)
    assert "X-Age-Required" not in anonymous
    client.force_login(alice)
    assert _through(client.get(SETTINGS))


@pytest.mark.django_db
def test_with_no_age_set_the_gate_asks_the_database_nothing(signed_in, django_assert_num_queries):
    from apps.users.age_gate import AgeGateMiddleware

    _asked(signed_in)
    request = SimpleNamespace(host=SimpleNamespace(name="api"), path=SETTINGS)

    with django_assert_num_queries(0):
        assert AgeGateMiddleware(lambda request: None).before(request) is None


@pytest.mark.parametrize(
    ("host", "path", "through"),
    [
        ("api", "/v0/users/me/", True),
        ("api", "/v0/users/me/age/", True),
        ("api", "/v0/users/me/age/store/", True),
        ("api", "/v0/schema/", True),
        ("api", "/v0/documents/", True),
        ("api", "/v0/documents/terms-of-service/", False),
        ("api", "/v0/users/me/deletion/", False),
        ("api", "/v0/users/me/age/other/", False),
        ("auth", "/v0/app/auth/session", True),
        ("auth", "/v0/browser/config", True),
        ("auth", "/v0/openapi.json", True),
        ("auth", "/v0/browser/auth/sessions", False),
        ("auth", "/v0/browser/account/authenticators", False),
        ("auth", "/o/authorize/", False),
        (None, "/v0/users/me/", False),
    ],
)
def test_what_is_let_through_is_named_per_host(host, path, through):
    assert let_through(SimpleNamespace(host=SimpleNamespace(name=host), path=path)) is through


def test_a_request_no_host_was_resolved_for_is_not_let_through():
    assert let_through(SimpleNamespace(path="/v0/users/me/")) is False
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}


@pytest.mark.django_db
def test_their_tokens_wait_too(alice, thirteen):
    alice.age_asked_from = timezone.localdate()

    with pytest.raises(PermissionDenied) as refused:
        refuse_a_paused_token(alice)

    assert (str(refused.value.detail), refused.value.get_codes()) == (HELD["detail"], "age_required")
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
@pytest.mark.parametrize("path", [ANSWER, STORE])
def test_support_signed_in_as_them_is_not_held_and_never_answers_for_them(client, signed_in, thirteen, path):
    _asked(signed_in)
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(signed_in.pk)
    session.save()

    assert _through(client.get(SETTINGS))
    response = client.post(path, {"birth_date": _years_ago(3)}, content_type="application/json")

    assert response.status_code == 403
    assert (response.json()["code"], response.json()["detail"]) == ("impersonating", str(REFUSED_MESSAGE))
    assert User.objects.filter(pk=signed_in.pk).exists()
{%- endif %}


@pytest.fixture(params=sorted(DELETION_BACKENDS))
def mode(request, settings):
    accounts = {**settings.ISIK["DJANGO"]["ACCOUNTS"], "DELETION_BACKEND": DELETION_BACKENDS[request.param]}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "ACCOUNTS": accounts}}
    return request.param


def _another_session_of(person):
    store = import_module(project.SESSION_ENGINE).SessionStore()
    store["_auth_user_id"] = str(person.pk)
    store.create()
    UserSession.objects.create(user=person, session_key=store.session_key, ip="127.0.0.1")
    return store.session_key


@pytest.mark.django_db
def test_too_young_deletes_the_account_tells_nobody_and_says_nothing_about_them(
    client, signed_in, thirteen, mode, logged, audited
):
    _asked(signed_in)
    here, elsewhere = client.session.session_key, _another_session_of(signed_in)

    response = _answer(client, _years_ago(12))

    # A 200, as an answer old enough: the request log says nothing by the status.
    assert (response.status_code, response.json()) == (200, {"account_kept": False})
    assert not User.objects.filter(email="alice@example.test").exists()
    assert not EmailAddress.objects.filter(email="alice@example.test").exists()
    assert not Session.objects.filter(session_key__in=[here, elsewhere]).exists()
    assert mail.outbox == []
    assert [line for line in logged if line["event"] == "accounts.too_young"] == [
        {"event": "accounts.too_young", "code": "apps.users.account_deletion"}
    ]
    assert [line["event"] for line in audited] == ["accounts.deleted"]
    said = str(logged) + str(audited)
    assert "alice@example.test" not in said
    assert _years_ago(12) not in said
    # Left behind by `anonymize` alone, and saying nothing of an age.
    for tombstone in User.objects.filter(pk=signed_in.pk):
        assert mode == "anonymize"
        assert (tombstone.age_checked_on, tombstone.age_checked_against, tombstone.age_asked_from) == (
            None,
            None,
            None,
        )
    assert client.get("/v0/users/me/").status_code in (401, 403)


@pytest.mark.django_db
def test_every_other_deletion_still_says_so(alice):
    delete_account(alice)

    assert [message.to for message in mail.outbox] == [["alice@example.test"]]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("given", "error", "code"),
    [
        ({}, "Enter your date of birth.", "required"),
        ({"birth_date": ""}, "Enter your date of birth.", "blank"),
        ({"birth_date": None}, "Enter your date of birth.", "null"),
        (
            {"birth_date": "2014-02-30"},
            "That isn't a date of birth. Check the day, the month and the year.",
            "not_a_birth_date",
        ),
    ],
)
def test_no_answer_and_no_birth_date_are_asked_for_again(client, signed_in, thirteen, given, error, code):
    _asked(signed_in)

    response = client.post(ANSWER, given, content_type="application/json")

    assert response.status_code == 400
    assert response.json()["birth_date"] == [{"message": error, "code": code}]
    assert User.objects.get(pk=signed_in.pk).age_checked_on is None


@pytest.mark.django_db
def test_the_answer_is_judged_by_the_day_it_is_where_they_are(client, signed_in, thirteen, monkeypatch):
    seen = []
    monkeypatch.setattr("apps.users.api.serializers.age_answer.refusal", lambda *given: seen.append(given) or None)
    _asked(signed_in)
    _answer(client, "2000-01-02", time_zone="Asia/Tokyo")
    User.objects.filter(pk=signed_in.pk).update(age_checked_on=None, age_checked_against=None)
    _asked(signed_in)
    _answer(client, "2000-01-02", time_zone="")

    assert seen == [("2000-01-02", 13, "Asia/Tokyo"), ("2000-01-02", 13, "")]


@pytest.mark.django_db
def test_an_answer_nobody_asked_for_deletes_nothing(client, signed_in, thirteen):
    assert _answer(client, _years_ago(3)).json() == {"account_kept": True}
    signed_in.refresh_from_db()
    assert signed_in.age_checked_on is None


@pytest.mark.django_db
def test_nobody_signed_in_answers(client, thirteen):
    assert _answer(client, _years_ago(20)).status_code in (401, 403)
    assert client.post(STORE).status_code in (401, 403)


@pytest.mark.django_db
@pytest.mark.parametrize(("minimum_age", "check", "asks"), [(13, True, True), (13, False, False), (0, True, False)])
def test_the_session_says_whether_the_app_asks_its_store(client, signed_in, settings, minimum_age, check, asks):
    settings.MINIMUM_AGE, settings.STORE_AGE_CHECK = minimum_age, check

    assert _session_user(client).get("store_age_check", False) is asks
{%- if cookiecutter.offline != "excluded" %}


@pytest.mark.django_db
@pytest.mark.parametrize(("enabled", "said"), [(True, 9), (False, None)])
def test_the_session_says_how_long_a_device_may_keep_a_copy(client, signed_in, settings, enabled, said):
    settings.OFFLINE, settings.OFFLINE_DAYS = enabled, 9

    assert _session_user(client).get("offline_days") == said
{%- endif %}


@pytest.mark.django_db
def test_the_stores_word_deletes_a_new_account(client, signed_in, thirteen, settings):
    settings.STORE_AGE_CHECK = True

    assert client.post(STORE).json() == {"account_kept": False}
    assert not User.objects.filter(email="alice@example.test").exists()
    assert mail.outbox == []


@pytest.mark.django_db
@pytest.mark.parametrize(("owes", "kept"), [(False, True), (True, False)])
def test_an_older_account_goes_on_the_stores_word_only_while_it_owes_an_answer(
    client, signed_in, thirteen, settings, owes, kept
):
    settings.STORE_AGE_CHECK = True
    _aged(signed_in, days=2)
    if owes:
        _asked(signed_in)

    assert client.post(STORE).json() == {"account_kept": kept}
    assert User.objects.filter(email="alice@example.test").exists() is kept


@pytest.mark.django_db
@pytest.mark.parametrize("flag", ["is_staff", "is_superuser"])
def test_staff_are_let_in_and_nothing_said_of_their_age_deletes_them(client, signed_in, thirteen, settings, flag):
    settings.STORE_AGE_CHECK = True
    _asked(signed_in)
    User.objects.filter(pk=signed_in.pk).update(**{flag: True})

    assert _age_due(client) is None
    assert _through(client.get(SETTINGS))
    assert _answer(client, _years_ago(3)).json() == {"account_kept": True}
    assert client.post(STORE).json() == {"account_kept": True}
    assert User.objects.filter(email="alice@example.test").exists()


@pytest.mark.django_db
@pytest.mark.parametrize(("minimum_age", "store_age_check"), [(0, True), (13, False)])
def test_the_stores_word_counts_only_while_it_is_asked(client, signed_in, settings, minimum_age, store_age_check):
    settings.MINIMUM_AGE, settings.STORE_AGE_CHECK = minimum_age, store_age_check

    assert client.post(STORE).json() == {"account_kept": True}
    assert User.objects.filter(pk=signed_in.pk).exists()
