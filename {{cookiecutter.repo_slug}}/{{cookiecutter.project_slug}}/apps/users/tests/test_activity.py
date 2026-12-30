"""The activity log: an account's own history, with that of what hangs off it."""

import json
from datetime import UTC, datetime, timedelta

import pgtrigger
import pytest
from allauth.account.models import EmailAddress
from allauth.mfa.models import Authenticator
{%- if cookiecutter.social_login != "excluded" %}
from allauth.socialaccount.models import SocialAccount
{%- endif %}
from allauth.usersessions.models import UserSession
from django.utils import timezone
from isik.django.apps.accounts import backends

{% if cookiecutter.impersonation != "excluded" %}from apps.impersonation.models import SupportSession
{% endif %}{% if cookiecutter.oauth_provider != "excluded" %}from apps.oauth_provider.models import Application
{% endif %}{% if cookiecutter.personal_access_tokens != "excluded" %}from apps.tokens.models import PersonalAccessToken
{% endif %}from apps.users.activity import ABOUT, PARTS
from apps.users.models import RecordedEmail, RecordedSecondFactor, RecordedSession, User


pytestmark = pytest.mark.django_db

SECRETS = {"secret": "S3CRET", "uid": "UID-9", "key": "SESSION-KEY", "ip": "10.9.8.7"}


@pytest.fixture
def ada():
    return User.objects.create_user(username="ada", email="ada@example.test", password="x")


@pytest.fixture
def bob():
    return User.objects.create_user(username="bob", email="bob@example.test", password="x")


def signed_in(user):
    key = f"{SECRETS['key']}-{user.username}"
    return UserSession.objects.create(
        user=user, ip=SECRETS["ip"], session_key=key, user_agent="Firefox", data={"k": SECRETS["key"]}
    )


def log(client, user, **asked):
    client.force_login(user)
    response = client.get(f"/v0/users/{user.pk}/history/", asked)
    assert response.status_code == 200
    return response.json()["results"]


def told(rows):
    return {(row["part"], row["action"], row["about"]) for row in rows}


def test_every_part_says_which_one_a_row_is_about():
    assert set(ABOUT) == set(PARTS)


def test_an_address_is_logged_from_its_adding_to_its_removal(client, ada):
    address = EmailAddress.objects.create(user=ada, email="second@example.test")
    address.verified = True
    address.save()
    address.delete()

    rows = log(client, ada, part="email")

    assert [(row["action"], row["about"], row["changes"]) for row in reversed(rows)] == [
        ("insert", "second@example.test", None),
        ("update", "second@example.test", {"verified": [False, True]}),
        ("delete", "second@example.test", None),
    ]


def test_a_second_factor_is_logged_but_not_each_use_of_it(client, ada):
    factor = Authenticator.objects.create(user=ada, type="totp", data={"secret": SECRETS["secret"]})
    factor.data = {"secret": "another"}
    factor.save()
    factor.delete()

    rows = log(client, ada, part="second_factor")

    assert sorted((row["action"], row["about"]) for row in rows) == [("delete", "totp"), ("insert", "totp")]


def test_a_sign_in_and_its_end_are_logged_by_browser(client, ada):
    signed_in(ada).delete()

    assert {("session", "insert", "Firefox"), ("session", "delete", "Firefox")} <= told(log(client, ada))
{%- if cookiecutter.social_login != "excluded" %}


def test_a_connection_is_logged_by_provider(client, ada):
    SocialAccount.objects.create(user=ada, provider="google", uid=SECRETS["uid"]).delete()

    assert told(log(client, ada, part="connection")) == {
        ("connection", "insert", "google"),
        ("connection", "delete", "google"),
    }
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}


def test_a_token_is_logged_by_name(client, ada):
    PersonalAccessToken.objects.create(user=ada, name="Backup script", token_checksum="c").delete()

    assert told(log(client, ada, part="token")) == {
        ("token", "insert", "Backup script"),
        ("token", "delete", "Backup script"),
    }
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}


def test_an_application_is_logged_by_name(client, ada):
    Application.objects.create(user=ada, name="Field notes", authorization_grant_type="authorization-code")

    assert ("application", "insert", "Field notes") in told(log(client, ada, part="application"))
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}


def test_support_signing_in_is_logged_by_who(client, ada):
    SupportSession.objects.create(user=ada, impersonator_label="Sam")

    assert told(log(client, ada, part="support_session")) == {("support_session", "insert", "Sam")}
{%- endif %}


def test_the_account_itself_is_about_nothing_else(client, ada):
    (row,) = log(client, ada, part="user")

    assert (row["action"], row["about"]) == ("insert", None)


def test_several_parts_can_be_asked_for_at_once(client, ada):
    EmailAddress.objects.create(user=ada, email="second@example.test")
    Authenticator.objects.create(user=ada, type="totp", data={})

    rows = log(client, ada, part=["email", "second_factor"])

    assert {row["part"] for row in rows} == {"email", "second_factor"}
    assert {row["part"] for row in log(client, ada)} >= {"user", "email", "second_factor"}


def test_a_day_is_asked_for_whole_both_ends_included(client, ada):
    today = timezone.now().date()
    yesterday, tomorrow = today - timedelta(days=1), today + timedelta(days=1)

    assert log(client, ada, happened_from=today, happened_until=today)
    assert log(client, ada, happened_from=tomorrow) == log(client, ada, happened_until=yesterday) == []


def test_each_part_is_counted_in_the_days_asked_for_and_the_days_with_something_are_named(client, ada, bob):
    late = datetime(2031, 3, 3, 20, tzinfo=UTC)
    EmailAddress.objects.create(user=ada, email="second@example.test")
    Authenticator.objects.create(user=ada, type="totp", data={})
    EmailAddress.objects.create(user=bob, email="third@example.test")
    with pgtrigger.ignore():
        RecordedEmail.pgh_event_model.objects.update(pgh_created_at=late)
    client.force_login(ada)

    def asked(what, zone, **query):
        return client.get(f"/v0/users/{ada.pk}/history/{what}/", query, headers={"X-Time-Zone": zone})

    whole = asked("counts", "UTC").json()
    assert whole["counts"]["email"] == whole["counts"]["second_factor"] == 1
    assert whole["total"] == sum(whole["counts"].values())
    fourth = {"happened_from": "2031-03-04", "happened_until": "2031-03-04"}
    assert asked("counts", "UTC", **fourth).json() == {"total": 0, "counts": dict.fromkeys(whole["counts"], 0)}
    assert asked("counts", "Asia/Tokyo", **fourth).json()["counts"]["email"] == 1
    assert asked("days", "UTC", month="2031-03-01").json() == {"days": ["2031-03-03"]}
    assert asked("days", "Asia/Tokyo", month="2031-03-01").json() == {"days": ["2031-03-04"]}
    assert asked("days", "UTC").status_code == asked("counts", "UTC", happened_from="soon").status_code == 400
    for what in ("counts", "days"):
        assert client.get(f"/v0/users/{bob.pk}/history/{what}/", {"month": "2031-03-01"}).status_code == 404


def test_a_part_there_is_not_is_refused(client, ada):
    client.force_login(ada)

    assert client.get(f"/v0/users/{ada.pk}/history/", {"part": "nothing"}).status_code == 400


def test_nobody_reads_another_persons(client, ada, bob):
    EmailAddress.objects.create(user=bob, email="second@example.test")

    assert "second@example.test" not in json.dumps(log(client, ada))
    assert client.get(f"/v0/users/{bob.pk}/history/").status_code == 404


def test_nothing_that_signs_anybody_in_is_kept_nor_where_they_were(ada):
    signed_in(ada)
    Authenticator.objects.create(user=ada, type="totp", data={"secret": SECRETS["secret"]})
{%- if cookiecutter.social_login != "excluded" %}
    SocialAccount.objects.create(user=ada, provider="google", uid=SECRETS["uid"], extra_data={"sub": SECRETS["uid"]})
{%- endif %}

    kept = [str(row) for part in PARTS.values() for row in part.model.pgh_event_model.objects.values()]

    assert kept
    assert not [secret for secret in SECRETS.values() if any(secret in row for row in kept)]


@pytest.mark.parametrize("backend", [backends.Erase, backends.Anonymize])
def test_deleting_the_account_leaves_none_of_it(ada, bob, backend):
    EmailAddress.objects.create(user=ada, email="removed@example.test").delete()
    EmailAddress.objects.create(user=ada, email="held@example.test")
    Authenticator.objects.create(user=ada, type="totp", data={})
    signed_in(ada)
    EmailAddress.objects.create(user=bob, email="other@example.test")
    pk = ada.pk

    backend().delete(ada)

    for model in (RecordedEmail, RecordedSecondFactor, RecordedSession):
        assert not model.pgh_event_model.objects.filter(user_id=pk).exists()
    assert list(RecordedEmail.pgh_event_model.objects.values_list("email", flat=True)) == ["other@example.test"]


def test_a_log_across_accounts_holds_nothing_of_anybody_elses(client, ada, bob):
    for user in (ada, bob):
        EmailAddress.objects.create(user=user, email=f"second-{user.username}@example.test")
        signed_in(user)
    client.force_login(ada)

    rows = client.get("/v0/users/history/", {"page_size": 100}).json()["results"]

    assert {"user", "email", "session"} <= {row["part"] for row in rows}
    assert {row["subject_id"] for row in rows} == {str(ada.pk)}
