"""The day an account was last used moves by every way in, once a day, and by nobody else's doing."""

import json
from datetime import timedelta
from uuid import uuid4

import pytest
from django.conf import settings
from django.contrib.auth.signals import user_logged_in
from django.db import connection
from django.test import Client
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from isik.django.apps.common.db.concurrency import current_concurrency_etag

from apps.common.links import api_path, auth_path
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.last_use import record_use
from apps.users.models.user import User
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.tests.conftest import PASSWORD


ME = api_path("users:users-me")
APP_LOGIN = auth_path("headless:app:account:login")
APP_SESSION = auth_path("headless:app:account:current_session")
AUTH_HOST = {"HTTP_HOST": f"auth.{settings.PARENT_HOST}"}


def _age(person, days=100):
    day = timezone.localdate() - timedelta(days=days)
    User.objects.filter(pk=person.pk).update(last_used_on=day, inactivity_warning=uuid4())
    return day


def _used_today(person):
    person.refresh_from_db()
    return (person.last_used_on, person.inactivity_warning) == (timezone.localdate(), None)


def _app_token(person):
    login = Client().post(
        APP_LOGIN,
        json.dumps({"email": person.email, "password": PASSWORD}),
        content_type="application/json",
        **AUTH_HOST,
    )
    return login.json()["meta"]["session_token"]


@pytest.mark.django_db
def test_a_new_account_counts_from_the_day_it_is_made(alice):
    assert (alice.last_used_on, alice.inactivity_warning) == (timezone.localdate(), None)


@pytest.mark.django_db
def test_a_browser_session_is_use(client, signed_in):
    _age(signed_in)

    assert client.get(ME).status_code == 200

    assert _used_today(signed_in)


@pytest.mark.django_db
@pytest.mark.parametrize(("path", "host"), [(ME, {}), (APP_SESSION, AUTH_HOST)], ids=["api", "auth"])
def test_the_apps_session_token_is_use_on_either_host(alice, path, host):
    token = _app_token(alice)
    _age(alice)

    assert Client().get(path, HTTP_X_SESSION_TOKEN=token, **host).status_code == 200

    assert _used_today(alice)


@pytest.mark.django_db
def test_signing_in_to_the_app_is_use_before_anything_is_asked_with_its_token(alice):
    _age(alice)

    _app_token(alice)

    assert _used_today(alice)


@pytest.mark.django_db
def test_every_sign_in_is_use(rf, alice):
    _age(alice)

    user_logged_in.send(sender=User, request=rf.get("/"), user=User.objects.get(pk=alice.pk))

    assert _used_today(alice)
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_a_personal_access_token_is_use(alice):
    token = make_token(user=alice, scopes=[], name="CI").issued_token
    _age(alice)

    response = Client().get(api_path("users:users-list"), HTTP_AUTHORIZATION=f"Bearer {token}")

    assert response.status_code == 200
    assert _used_today(alice)
{%- endif %}


@pytest.mark.django_db
@pytest.mark.parametrize("headers", [{}, {"HTTP_X_SESSION_TOKEN": "nobody"}, {"HTTP_AUTHORIZATION": "Bearer nobody"}])
def test_a_request_by_nobody_is_nobodys_use(alice, headers):
    day = _age(alice)

    Client().get(ME, **headers)

    alice.refresh_from_db()
    assert alice.last_used_on == day
    assert alice.inactivity_warning is not None
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_support_signed_in_as_them_is_not_their_use(client, signed_in):
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(uuid4())
    session.save()
    day = _age(signed_in)

    assert client.get(ME).status_code == 200

    signed_in.refresh_from_db()
    assert signed_in.last_used_on == day
    assert signed_in.inactivity_warning is not None
{%- endif %}


@pytest.mark.django_db
def test_it_is_written_once_a_day_and_leaves_everybody_else_alone(client, signed_in):
    other = User.objects.create_user(email="other@example.test")
    day = _age(other)
    _age(signed_in, days=1)

    def writes():
        with CaptureQueriesContext(connection) as queries:
            client.get(ME)
        return sum('UPDATE "users_user"' in query["sql"] for query in queries.captured_queries)

    assert (writes(), writes()) == (1, 0)
    other.refresh_from_db()
    assert other.last_used_on == day


@pytest.mark.django_db
def test_it_moves_neither_the_version_nor_the_history(alice):
    _age(alice)
    alice.refresh_from_db()
    etag, updated_at = current_concurrency_etag(User, alice.pk), alice.updated_at
    events = User.pgh_event_model.objects.filter(pgh_obj_id=alice.pk).count()

    record_use(alice)

    assert _used_today(alice)
    assert (current_concurrency_etag(User, alice.pk), alice.updated_at) == (etag, updated_at)
    assert User.pgh_event_model.objects.filter(pgh_obj_id=alice.pk).count() == events


@pytest.mark.django_db
def test_a_full_save_after_it_keeps_the_day(alice):
    _age(alice)
    alice.refresh_from_db()

    record_use(alice)
    alice.save()

    assert _used_today(alice)


@pytest.mark.django_db
def test_the_time_zone_the_device_says_is_kept_and_followed_when_it_moves(client, signed_in):
    def kept(**headers):
        assert client.get(ME, **headers).status_code == 200
        signed_in.refresh_from_db()
        return signed_in.time_zone

    assert kept() == ""
    assert kept(HTTP_X_TIME_ZONE="Europe%2FBerlin") == "Europe/Berlin"
    # Neither saying nothing nor nonsense takes it away.
    assert kept() == kept(HTTP_X_TIME_ZONE="Mars/Olympus") == kept(HTTP_X_TIME_ZONE="../etc") == "Europe/Berlin"
    assert kept(HTTP_X_TIME_ZONE="America/New_York") == "America/New_York"


@pytest.mark.django_db
def test_a_time_zone_alone_leaves_the_day_and_a_known_one_is_not_written_again(alice, django_assert_num_queries):
    record_use(alice, "Europe/Berlin")
    with django_assert_num_queries(0):
        record_use(alice, "Europe/Berlin")

    alice.save()
    alice.refresh_from_db()
    assert (alice.time_zone, alice.last_used_on) == ("Europe/Berlin", timezone.localdate())
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_the_time_zone_of_support_signed_in_as_them_is_not_theirs(client, signed_in):
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(uuid4())
    session.save()

    client.get(ME, HTTP_X_TIME_ZONE="Europe/Berlin")

    signed_in.refresh_from_db()
    assert signed_in.time_zone == ""
{%- endif %}
