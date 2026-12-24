"""With an age set, no way in makes an account that skips the question: a signup, a provider's, an invitation's."""

from datetime import timedelta

import pytest
{%- if cookiecutter.social_login != "excluded" %}
from allauth.account.models import EmailAddress
from allauth.socialaccount.models import SocialAccount
{%- endif %}
from django.contrib.sessions.models import Session
from django.core import mail
{%- if cookiecutter.social_login != "excluded" %}
from django.test import Client
{%- endif %}
from django.utils import timezone

{% if cookiecutter.social_login != "excluded" -%}
from apps.common.links import auth_path
{% endif -%}
{% if cookiecutter.invitations != "excluded" -%}
from apps.invitations.lookup import SESSION_KEY
{% endif -%}
from apps.users.models.user import User
from apps.users.tests.conftest import PASSWORD, {% if cookiecutter.social_login != "excluded" %}back_from_a_provider, {% endif %}signup_names


TOO_YOUNG = {
    "message": "You are not old enough for an account here.",
    "code": "too_young",
    "param": "birth_date",
}


@pytest.fixture(autouse=True)
def _thirteen(settings):
    settings.MINIMUM_AGE = 13


def _born(years, days=0):
    today = timezone.localdate()
    day = min(today.day, 28)
    return (today.replace(year=today.year - years, day=day) - timedelta(days=days)).isoformat()


def _signup(**given):
    return {
        "email": "new@example.test",
        "password": PASSWORD,
{%- if cookiecutter.phone == "required" %}
        "phone": "+14155550123",
{%- endif %}
        **signup_names("newcomer"),
        **given,
    }


def _made():
    return User.objects.filter(email="new@example.test").first()


@pytest.mark.django_db
def test_a_signup_old_enough_keeps_the_day_and_the_age_and_no_birth_date(headless):
    response = headless.call("POST", "account:signup", _signup(birth_date=_born(30), time_zone="Europe/Istanbul"))

    assert response.status_code == 401
    person = _made()
    assert (person.age_checked_on, person.age_checked_against, person.age_asked_from) == (
        timezone.localdate(),
        13,
        None,
    )


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("given", "judged"),
    [
        ({"birth_date": "2000-01-02", "time_zone": "Asia/Tokyo"}, ("2000-01-02", 13, "Asia/Tokyo")),
        # No form field takes a null character, so neither reaches the judging.
        ({"birth_date": "2000\0", "time_zone": "Asia\0"}, (None, 13, None)),
    ],
)
def test_the_date_is_judged_by_the_day_it_is_where_they_are(headless, monkeypatch, given, judged):
    seen = []
    monkeypatch.setattr("apps.users.signup_form.refusal", lambda *asked: seen.append(asked))

    headless.call("POST", "account:signup", _signup(**given))

    assert seen == [judged]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("given", "message", "code"),
    [
        ({}, "Enter your date of birth.", "required"),
        (
            {"birth_date": "2014-02-30"},
            "That isn't a date of birth. Check the day, the month and the year.",
            "not_a_birth_date",
        ),
    ],
)
def test_no_client_skips_the_question(headless, given, message, code):
    response = headless.call("POST", "account:signup", _signup(**given))

    assert response.status_code == 400
    assert response.json()["errors"] == [{"message": message, "code": code, "param": "birth_date"}]
    assert _made() is None


@pytest.mark.django_db
def test_too_young_makes_no_account_sends_nothing_and_counts_one(client, headless, logged, audited):
    session = client.session
    session["kept"] = "x"
    session.save()

    response = headless.call("POST", "account:signup", _signup(birth_date=_born(12)))

    assert response.status_code == 400
    assert response.json()["errors"] == [TOO_YOUNG]
    assert _made() is None
    assert mail.outbox == []
    # What the session held of them went with it.
    assert not Session.objects.filter(session_key=session.session_key).exists()
    (line,) = [line for line in logged if line["event"] == "accounts.too_young"]
    assert line == {"event": "accounts.too_young", "code": "apps.users.signup_form"}
    assert audited == []
    assert _born(12) not in str(logged)
    assert "new@example.test" not in str(logged)


@pytest.mark.django_db
def test_with_no_age_set_whatever_is_sent_is_ignored(headless, settings):
    settings.MINIMUM_AGE = 0

    response = headless.call("POST", "account:signup", _signup(birth_date="nonsense", time_zone="x"))

    assert response.status_code == 401
    person = _made()
    assert (person.age_checked_on, person.age_checked_against, person.age_asked_from) == (None, None, None)
{%- if cookiecutter.invitations != "excluded" %}


@pytest.mark.django_db
def test_an_invitation_asks_too_and_is_not_spent_on_somebody_too_young(client, headless):
    from apps.invitations.models import DirectInvitation
    from apps.invitations.services import issue_direct_invitation

    boss = User.objects.create_superuser(username="boss", email="boss@example.test", password=PASSWORD)
    _, token = issue_direct_invitation(email="new@example.test", issued_by=boss)
    session = client.session
    session[SESSION_KEY] = token
    session.save()

    assert headless.call("POST", "account:signup", _signup()).json()["errors"][0]["code"] == "required"
    assert headless.call("POST", "account:signup", _signup(birth_date=_born(12))).json()["errors"] == [TOO_YOUNG]

    assert SESSION_KEY not in client.session
    assert DirectInvitation.objects.get().status == DirectInvitation.Status.PENDING
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.django_db
def test_a_provider_signup_is_asked_and_too_young_leaves_nothing_of_it(client, headless, providers):
    back_from_a_provider(client.session, "new@example.test")

    missing = headless.call("POST", "socialaccount:provider_signup", _signup())
    assert missing.json()["errors"] == [
        {"message": "Enter your date of birth.", "code": "required", "param": "birth_date"}
    ]
    # Still waiting to be finished.
    assert headless.call("GET", "socialaccount:provider_signup").status_code == 200

    refused = headless.call("POST", "socialaccount:provider_signup", _signup(birth_date=_born(12)))

    assert refused.json()["errors"] == [TOO_YOUNG]
    assert headless.call("GET", "socialaccount:provider_signup").status_code == 409
    assert (_made(), SocialAccount.objects.count(), EmailAddress.objects.count()) == (None, 0, 0)
    assert mail.outbox == []


@pytest.mark.django_db
def test_a_provider_signup_old_enough_keeps_the_answer(client, headless, providers):
    back_from_a_provider(client.session, "new@example.test")

    headless.call("POST", "socialaccount:provider_signup", _signup(birth_date=_born(13), time_zone="UTC"))

    person = _made()
    assert (person.age_checked_against, person.age_asked_from) == (13, None)
    assert SocialAccount.objects.get().user == person


@pytest.mark.django_db
def test_the_apps_pending_provider_signup_goes_with_its_session(client, providers):
    """The phone's Apple or Google token ends here too: the app holds the same pending signup by its token."""
    from importlib import import_module

    from django.conf import settings

    session = import_module(settings.SESSION_ENGINE).SessionStore()
    session.create()
    back_from_a_provider(session, "new@example.test")

    def finish(**given):
        return Client().post(
            auth_path("headless:app:socialaccount:provider_signup"),
            _signup(**given),
            content_type="application/json",
            HTTP_HOST=f"auth.{settings.PARENT_HOST}",
            HTTP_X_SESSION_TOKEN=session.session_key,
        )

    assert finish().json()["errors"][0]["code"] == "required"
    assert finish(birth_date=_born(12)).json()["errors"] == [TOO_YOUNG]
    # allauth's answer to a session that is gone.
    assert finish(birth_date=_born(30)).status_code == 410
    assert _made() is None
{%- endif %}
