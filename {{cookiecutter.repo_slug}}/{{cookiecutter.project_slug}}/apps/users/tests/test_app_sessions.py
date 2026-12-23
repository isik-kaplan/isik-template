import time
from datetime import timedelta

import pytest
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.core.exceptions import ImproperlyConfigured
from django.test import Client, RequestFactory
from django.utils import timezone

from apps.users.app_sessions import RENEWED_AT_KEY, AppSessionTokenStrategy, lifetime_seconds
from apps.users.models.site_settings import SiteSettings
from apps.users.session_lifetime import app_session_days


DAY = 86_400


def _days_left(key):
    return round((Session.objects.get(session_key=key).expire_date - timezone.now()) / timedelta(days=1))


def _stored(*, renewed_days_ago=None, days_left):
    store = SessionStore()
    if renewed_days_ago is not None:
        store[RENEWED_AT_KEY] = int(time.time() - renewed_days_ago * DAY)
    store.set_expiry(days_left * DAY)
    store.create()
    return store.session_key


@pytest.mark.parametrize(("given", "read"), [("90", 90), (" 0 ", 0), ("Site", "site")])
def test_the_days_are_a_number_zero_or_site(given, read):
    assert app_session_days(given) == read


@pytest.mark.parametrize("given", ["-1", "ninety", "", "1.5"])
def test_anything_else_stops_the_start(given):
    with pytest.raises(ImproperlyConfigured) as raised:
        app_session_days(given)
    assert str(raised.value) == (
        f"ACCOUNTS__APP_SESSION_DAYS is {given.strip().lower()!r}; it is a number of days, 0 for until they sign out, "
        "or site"
    )


@pytest.mark.django_db
def test_a_new_app_session_lasts_the_days_set(settings):
    settings.ACCOUNT_APP_SESSION_DAYS = 30
    request = RequestFactory().get("/")
    request.session = SessionStore()
    request.session["signed_in"] = True

    key = AppSessionTokenStrategy().create_session_token(request)

    assert _days_left(key) == 30
    assert time.time() - request.session[RENEWED_AT_KEY] < 60


@pytest.mark.django_db
def test_zero_keeps_it_until_they_sign_out(settings):
    settings.ACCOUNT_APP_SESSION_DAYS = 0
    assert lifetime_seconds() == 3650 * DAY


@pytest.mark.django_db
def test_under_site_the_admin_sets_the_days(settings):
    settings.ACCOUNT_APP_SESSION_DAYS = "site"
    SiteSettings.objects.create(app_session_days=12)
    assert lifetime_seconds() == 12 * DAY


@pytest.mark.django_db
def test_a_session_used_past_half_its_life_is_renewed(settings):
    settings.ACCOUNT_APP_SESSION_DAYS = 30
    key = _stored(renewed_days_ago=16, days_left=14)

    session = AppSessionTokenStrategy().lookup_session(key)

    assert _days_left(key) == 30
    assert time.time() - session[RENEWED_AT_KEY] < 60


@pytest.mark.django_db
def test_one_used_sooner_is_left_as_it_is(settings):
    settings.ACCOUNT_APP_SESSION_DAYS = 30
    key = _stored(renewed_days_ago=10, days_left=20)

    AppSessionTokenStrategy().lookup_session(key)

    assert _days_left(key) == 20


@pytest.mark.django_db
def test_one_at_exactly_half_its_life_is_left_as_it_is(settings, monkeypatch):
    settings.ACCOUNT_APP_SESSION_DAYS = 30
    now = 1_800_000_000
    store = SessionStore()
    store[RENEWED_AT_KEY] = now - 15 * DAY
    store.set_expiry(15 * DAY)
    store.create()
    monkeypatch.setattr("apps.users.app_sessions.time.time", lambda: now)

    AppSessionTokenStrategy().lookup_session(store.session_key)

    assert _days_left(store.session_key) == 15


@pytest.mark.django_db
def test_one_from_before_this_takes_the_lifetime_at_once(settings):
    settings.ACCOUNT_APP_SESSION_DAYS = 30
    key = _stored(days_left=3)

    AppSessionTokenStrategy().lookup_session(key)

    assert _days_left(key) == 30


@pytest.mark.django_db
def test_an_unknown_token_finds_nothing():
    assert AppSessionTokenStrategy().lookup_session("nobody") is None


@pytest.mark.django_db
def test_using_the_api_with_the_apps_token_renews_it(client, signed_in, settings):
    settings.ACCOUNT_APP_SESSION_DAYS = 30
    key = client.session.session_key
    stored = SessionStore(key)
    stored[RENEWED_AT_KEY] = int(time.time() - 20 * DAY)
    stored.set_expiry(10 * DAY)
    stored.save()

    response = Client().get("/v0/users/me/", HTTP_X_SESSION_TOKEN=key)

    assert response.status_code == 200
    assert _days_left(key) == 30
