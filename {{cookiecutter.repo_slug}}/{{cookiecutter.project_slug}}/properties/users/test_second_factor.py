"""Who must have a second factor, drawn: the rule, the date, their own setting and the factors they hold decide
whether the gate holds them, what `me` and staff read, whether their tokens wait, and which reminders go."""

import contextlib
import datetime
from importlib import import_module

import pytest
from allauth.account.models import EmailAddress
from allauth.mfa.adapter import get_adapter
from allauth.mfa.models import Authenticator
from django.conf import settings as django_settings
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.db.models import Q
from django.test import Client
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.features.operations import set_setting
from isik.django.apps.notifications.kinds import rendered, text_of
from isik.django.apps.tasks.declarations import NOTHING_DONE
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
from rest_framework.exceptions import PermissionDenied
{%- endif %}

from apps.notifications.kinds import SECOND_FACTOR_REMINDER
from apps.notifications.models import Notice
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.second_factor_requirement import (
    PRESETS,
    has_a_second_factor,
    mfa_settings_are_valid,
    required_from,
    requirement,
    rule,
)
from apps.users.tasks.second_factor_reminders import DUE, due, remind_of_second_factor
from apps.users.tests.conftest import PASSWORD, Headless
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
from apps.users.token_pause import refuse_a_paused_token
{%- endif %}


TODAY = datetime.date(2030, 6, 1)
HERE = "properties.users.test_second_factor"
FACTOR_KINDS = (Authenticator.Type.TOTP, Authenticator.Type.WEBAUTHN, Authenticator.Type.RECOVERY_CODES)


def staff_by_queryset():
    return User.objects.filter(is_staff=True)


def superusers_by_q():
    return Q(is_superuser=True)


def not_a_rule():
    return "everybody"


NAMED_ALICE = Q(username="alice")
# Each rule beside who it covers, for a person of this rank and name.
RULES = {
    **{name: None for name in PRESETS},
    f"{HERE}.staff_by_queryset": lambda user: user.is_staff,
    f"{HERE}.superusers_by_q": lambda user: user.is_superuser,
    f"{HERE}.NAMED_ALICE": lambda user: user.username == "alice",
}
PRESET_COVERS = {
    "off": lambda user: False,
    "superusers": lambda user: user.is_superuser,
    "staff": lambda user: user.is_staff or user.is_superuser,
    "everyone": lambda user: True,
}


@contextlib.contextmanager
def _rolled_back():
    with transaction.atomic():
        yield
        transaction.set_rollback(True)


def _person(username="alice", **fields):
    user = User.objects.create_user(username=username, email=f"{username}@example.test", password=PASSWORD, **fields)
    EmailAddress.objects.create(user=user, email=user.email, verified=True, primary=True)
    return user


def _covers(name, user):
    return (PRESET_COVERS.get(name) or RULES[name])(user)


def _configure(settings, *, enabled=True, name="off", days_ahead=None):
    settings.MFA_ENABLED = enabled
    settings.MFA_REQUIRED = name
    start = None if days_ahead is None else TODAY + datetime.timedelta(days=days_ahead)
    settings.MFA_REQUIRED_FROM = "" if start is None else start.isoformat()
    return start


# Each rule made by a function or a Q, every run: 25 draws over seven rules can miss one.
PLAIN = {"enabled": True, "own_setting": False, "factors": set(), "is_staff": False, "is_superuser": False}


@pytest.mark.django_db
@example(**{**PLAIN, "is_staff": True}, name=f"{HERE}.staff_by_queryset", days_ahead=None)
@example(**{**PLAIN, "is_superuser": True}, name=f"{HERE}.superusers_by_q", days_ahead=1)
@example(**PLAIN, name=f"{HERE}.NAMED_ALICE", days_ahead=-1)
@given(
    enabled=st.booleans(),
    name=st.sampled_from(sorted(RULES)),
    days_ahead=st.one_of(st.none(), st.integers(-5, 5)),
    own_setting=st.booleans(),
    factors=st.sets(st.sampled_from(FACTOR_KINDS)),
    is_staff=st.booleans(),
    is_superuser=st.booleans(),
)
def test_the_requirement_is_the_rule_from_its_date_or_their_own_setting(
    settings, enabled, name, days_ahead, own_setting, factors, is_staff, is_superuser
):
    start = _configure(settings, enabled=enabled, name=name, days_ahead=days_ahead)
    with _rolled_back():
        user = _person(is_staff=is_staff, is_superuser=is_superuser)
        if own_setting:
            set_setting(user, "two_factor_required", True)
        for kind in factors:
            Authenticator.objects.create(user=user, type=kind, data={})

        found = requirement(user, today=TODAY)

        has = bool(factors - {Authenticator.Type.RECOVERY_CODES})
        by_rule = enabled and _covers(name, user)
        assert found.has is has is has_a_second_factor(user)
        assert found.required is (enabled and (own_setting or by_rule))
        ahead = start if start is not None and start > TODAY else None
        assert found.required_from == (ahead if found.required and not (enabled and own_setting) else None)
        assert found.reason == ("setting" if enabled and own_setting else "policy" if by_rule else None)
        # allauth's own question counts recovery codes too; only MFA__ENABLED off silences it.
        assert get_adapter().is_mfa_enabled(user) is (enabled and bool(factors))


@given(value=st.one_of(st.just(""), st.dates().map(datetime.date.isoformat), st.text(max_size=12)))
def test_a_date_is_read_or_the_startup_check_names_it(settings, value):
    settings.MFA_REQUIRED = "off"
    settings.MFA_REQUIRED_FROM = value
    try:
        parsed = datetime.date.fromisoformat(value) if value else None
    except ValueError:
        assert [error.id for error in mfa_settings_are_valid(None)] == ["users.E102"]
    else:
        assert required_from() == parsed
        assert mfa_settings_are_valid(None) == []


@given(name=st.sampled_from(["apps.nowhere.rule", f"{HERE}.TODAY", f"{HERE}.not_a_rule", "not a path"]))
def test_a_rule_that_is_none_is_named_at_startup(settings, name):
    settings.MFA_REQUIRED = name
    settings.MFA_REQUIRED_FROM = ""

    assert [error.id for error in mfa_settings_are_valid(None)] == ["users.E101"]
    with pytest.raises((ImportError, TypeError)):
        rule()


API_PATHS = ["/v0/users/me/", "/v0/users/me/reauthentication/", "/v0/groups/", "/v0/users/"]
AUTH_PATHS = ["/v0/browser/auth/session", "/v0/browser/account/authenticators", "/v0/browser/account/email"]
SETTING_IT_UP = {
    "/v0/users/me/",
    "/v0/users/me/reauthentication/",
    "/v0/browser/auth/session",
    "/v0/browser/account/authenticators",
}


@pytest.mark.django_db
@example(required=True, has=False, path="/v0/groups/", by="cookie", impersonated=False)
@example(required=True, has=False, path="/v0/browser/account/email", by="token", impersonated=False)
@example(required=True, has=False, path="/v0/groups/", by="cookie", impersonated=True)
@example(required=True, has=False, path="/v0/groups/", by="nobody", impersonated=False)
@example(required=True, has=False, path="/v0/groups/", by="stale token", impersonated=False)
@given(
    required=st.booleans(),
    has=st.booleans(),
    path=st.sampled_from(API_PATHS + AUTH_PATHS),
    by=st.sampled_from(["cookie", "token", "stale token", "nobody"]),
    impersonated=st.booleans(),
)
def test_the_gate_holds_exactly_who_must_have_one_and_has_none_outside_setting_it_up(
    client, settings, required, has, path, by, impersonated
):
    _configure(settings, name="everyone" if required else "off")
{%- if cookiecutter.impersonation == "excluded" %}
    impersonated = False
{%- endif %}
    host = f"auth.{django_settings.PARENT_HOST}" if path in AUTH_PATHS else "testserver"
    with _rolled_back():
        user = _person()
        if has:
            Authenticator.objects.create(user=user, type=Authenticator.Type.TOTP, data={})
        client.logout()
        client.force_login(user)
{%- if cookiecutter.impersonation != "excluded" %}
        if impersonated:
            session = client.session
            session[IMPERSONATOR_SESSION_KEY] = str(user.pk)
            session.save()
{%- endif %}
        headers = {"HTTP_HOST": host}
        if by == "cookie":
            caller = client
        else:
            caller = Client()
            if by == "token":
                headers["HTTP_X_SESSION_TOKEN"] = client.session.session_key
            elif by == "stale token":
                stale = import_module(django_settings.SESSION_ENGINE).SessionStore()
                stale.create()
                headers["HTTP_X_SESSION_TOKEN"] = stale.session_key

        response = caller.get(path, **headers)

        signed_in = by in ("cookie", "token") and not (impersonated and by == "cookie")
        held = required and not has and signed_in and path not in SETTING_IT_UP
        assert ("X-Second-Factor-Required" in response) is held
        if held:
            assert (response.status_code, response.json()["code"]) == (403, "second_factor_required")
        if path == "/v0/users/me/" and by == "cookie":
            assert response.json()["second_factor"]["has"] is has
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}


@pytest.mark.django_db
@given(pause=st.booleans(), required=st.booleans(), has=st.booleans())
def test_a_token_waits_exactly_while_paused_and_its_owner_must_set_one_up(settings, pause, required, has):
    _configure(settings, name="everyone" if required else "off")
    settings.MFA_PAUSE_TOKENS = pause
    with _rolled_back():
        user = _person()
        if has:
            Authenticator.objects.create(user=user, type=Authenticator.Type.WEBAUTHN, data={})
        if pause and required and not has:
            with pytest.raises(PermissionDenied):
                refuse_a_paused_token(user)
        else:
            refuse_a_paused_token(user)
{%- endif %}


def _grant(user, *names):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    user.user_permissions.add(*PermissionRow.objects.filter(content_type=sentinel, codename__in=names))


@pytest.mark.django_db
@example(target="plain", manages=True, superuser=False, proven=True)
@example(target="self", manages=True, superuser=False, proven=True)
@example(target="root", manages=True, superuser=False, proven=True)
@example(target="root", manages=True, superuser=True, proven=True)
@example(target="plain", manages=True, superuser=False, proven=False)
@example(target="plain", manages=False, superuser=False, proven=True)
@given(
    target=st.sampled_from(["plain", "self", "root"]),
    manages=st.booleans(),
    superuser=st.booleans(),
    proven=st.booleans(),
)
def test_a_reset_deletes_every_factor_only_for_a_proven_manager_of_somebody_else(
    client, settings, target, manages, superuser, proven
):
    _configure(settings)
    with _rolled_back():
        actor = _person(is_superuser=superuser)
        if manages:
            _grant(actor, Permission.USERS_MANAGE_USER)
        person = actor if target == "self" else _person("bob", is_superuser=target == "root")
        for kind in FACTOR_KINDS:
            Authenticator.objects.create(user=person, type=kind, data={})
        client.logout()
        client.force_login(actor)
        if proven:
            Headless(client).prove()
        url = f"/v0/users/{person.pk}/second-factor/"

        read = client.get(url)
        response = client.delete(url)

        may = manages or superuser
        assert read.status_code == (200 if may else 403)
        refused = target == "self" or (target == "root" and not superuser)
        reset = may and proven and not refused
        assert Authenticator.objects.filter(user=person).exists() is not reset
        sent = Notice.objects.filter(kind__name="second_factor_reset", snapshot__user=str(person.pk)).exists()
        assert sent is reset
        if reset:
            assert response.json() == {"required": False, "required_from": None, "reason": None, "has": False}


@pytest.mark.django_db
# Somebody reminded, every run: one draw in eight.
@example(schedule=[30, 7, 1], has=False, active=True, enabled=True)
# Run again within a stage already sent, every run.
@example(schedule=[30, 20], has=False, active=True, enabled=True)
@given(
    schedule=st.lists(st.integers(1, 40), min_size=1, max_size=6),
    has=st.booleans(),
    active=st.booleans(),
    enabled=st.booleans(),
)
def test_each_stage_goes_once_to_whoever_will_need_one_and_has_none(settings, schedule, has, active, enabled):
    start = _configure(settings, enabled=enabled, name="everyone", days_ahead=10)
    with _rolled_back():
        user = _person(is_active=active)
        if has:
            Authenticator.objects.create(user=user, type=Authenticator.Type.TOTP, data={})
        expected = []
        # Days only move forward, so the runs are drawn as days left, most first.
        for days_left in sorted(schedule, reverse=True):
            today = start - datetime.timedelta(days=days_left)
            remind_of_second_factor(today=today)
            variant = due(days_left)
            urgency = [name for name, _within in DUE]
            already = any(urgency.index(sent) <= urgency.index(variant) for sent in expected)
            if enabled and active and not has and not already:
                expected.append(variant)
        # The day itself and after send nothing.
        assert remind_of_second_factor(today=start) == NOTHING_DONE

        notices = Notice.objects.filter(kind__name=str(SECOND_FACTOR_REMINDER))
        assert sorted(notice.variant for notice in notices) == sorted(expected)
        for notice in notices:
            said = rendered(text_of(str(SECOND_FACTOR_REMINDER)).message, notice.snapshot, notice.variant)
            assert start.isoformat() in said
