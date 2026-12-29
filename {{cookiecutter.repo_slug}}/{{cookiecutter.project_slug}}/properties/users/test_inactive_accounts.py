"""An account is deleted for want of use only a full warning after the mail about it went out, and any use by its own
person, by whatever way in, starts the count again."""

from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import pytest
from django.db import transaction
from django.test import Client, override_settings
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st

{% if cookiecutter.billing != "excluded" -%}
from apps.billing.models import Subscription
{% endif -%}
from apps.common.links import api_path
from apps.notifications.models import Notice
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.last_use import record_use
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.tasks.inactive_accounts import (
    delete_inactive_account,
    sweep_inactive_accounts,
    warn_inactive_account,
)
from conftest import deliver_waiting_notices


AFTER, WARNING = 100, 10
ZONES = ["Europe/Berlin", "Asia/Tokyo"]
ON = {"DELETE_INACTIVE": True, "INACTIVE_AFTER_DAYS": AFTER, "INACTIVE_WARNING_DAYS": WARNING}
WAYS = [
    "nobody",
    "cookie",
    "app",
{%- if cookiecutter.impersonation != "excluded" %}
    "support",
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    "token",
{%- endif %}
]


def _unused(days, **fields):
    person = User.objects.create_user(email="person@example.test", **fields)
    User.objects.filter(pk=person.pk).update(last_used_on=timezone.localdate() - timedelta(days=days))
    person.refresh_from_db()
    return person


def _sweep(days):
    clock = SimpleNamespace(localdate=lambda: timezone.localdate() + timedelta(days=days))
    with patch("apps.users.tasks.inactive_accounts.timezone", clock):
        sweep_inactive_accounts()
    deliver_waiting_notices()


def _warnings():
    return Notice.objects.filter(kind__name="inactivity_warning").count()


def _asks(person, way):
    last_used_on = person.last_used_on
    client, headers = Client(), {}
    if way in ("cookie", "app", "support"):
        client.force_login(person)
{%- if cookiecutter.impersonation != "excluded" %}
    if way == "support":
        session = client.session
        session[IMPERSONATOR_SESSION_KEY] = str(uuid4())
        session.save()
{%- endif %}
    if way == "app":
        headers["HTTP_X_SESSION_TOKEN"] = client.session.session_key
        client = Client()
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    if way == "token":
        headers["HTTP_AUTHORIZATION"] = f"Bearer {make_token(user=person, scopes=[], name='CI').issued_token}"
{%- endif %}
    # After signing in, which is use of its own.
    User.objects.filter(pk=person.pk).update(last_used_on=last_used_on, inactivity_warning=uuid4())
    return client.get(api_path("users:users-list"), **headers)


@pytest.mark.django_db
@given(told=st.lists(st.sampled_from([*ZONES, "", "Mars/Olympus", "../etc", "\0"]), max_size=5))
@example(told=["Europe/Berlin", "Mars/Olympus"])
def test_the_account_keeps_the_last_time_zone_there_is(told):
    with transaction.atomic():
        person = _unused(0)
        for zone in told:
            record_use(person, zone)

        kept = User.objects.get(pk=person.pk).time_zone
        assert kept == person.time_zone == next((zone for zone in reversed(told) if zone in ZONES), "")
        transaction.set_rollback(True)


@pytest.mark.django_db
@pytest.mark.parametrize("way", WAYS)
@given(days=st.integers(0, 2000))
@example(days=0)
@example(days=1)
def test_only_its_own_person_asking_is_use(way, days):
    with transaction.atomic():
        person = _unused(days)
        before = person.last_used_on

        _asks(person, way)

        person.refresh_from_db()
        used = way not in ("nobody", "support")
        assert person.last_used_on == (timezone.localdate() if used else before)
        assert (person.inactivity_warning is None) is (used and days > 0)
        transaction.set_rollback(True)


@pytest.mark.django_db
@given(idle=st.integers(0, 3 * AFTER), later=st.integers(1, 3 * WARNING), happens=st.sampled_from(["", "used", "off"]))
@example(idle=AFTER - WARNING - 1, later=WARNING, happens="")
@example(idle=AFTER - WARNING, later=WARNING, happens="")
@example(idle=AFTER, later=WARNING - 1, happens="")
@example(idle=AFTER, later=WARNING, happens="used")
@example(idle=AFTER, later=WARNING, happens="off")
def test_it_goes_only_a_full_warning_after_the_mail_and_unused_since(idle, later, happens):
    with transaction.atomic(), override_settings(**ON):
        person = _unused(idle)
        _sweep(0)
        warned = idle >= AFTER - WARNING
        assert _warnings() == warned

        if happens == "used":
            record_use(person)
        if happens == "off":
            with override_settings(DELETE_INACTIVE=False):
                _sweep(later)
                assert User.objects.filter(pk=person.pk).exists()
        _sweep(later)

        gone = warned and later >= WARNING and not happens
        assert User.objects.filter(email="person@example.test").exists() is not gone
        transaction.set_rollback(True)


NEVER = {
    "staff": {"is_staff": True},
    "superuser": {"is_superuser": True},
    "deactivated": {"is_active": False},
    "already scheduled": {"deletes_at": timezone.now() + timedelta(days=1)},
}


@pytest.mark.django_db
@pytest.mark.parametrize("why", NEVER)
@given(idle=st.integers(AFTER, 20 * AFTER), later=st.integers(WARNING, 5 * WARNING))
def test_some_are_never_warned_nor_deleted(why, idle, later):
    with transaction.atomic(), override_settings(**ON):
        person = _unused(idle, **NEVER[why])

        _sweep(0)
        warn_inactive_account(str(person.pk))
        delete_inactive_account(str(person.pk))
        _sweep(later)

        assert _warnings() == 0
        assert User.objects.filter(pk=person.pk, email=person.email).exists()
        transaction.set_rollback(True)
{%- if cookiecutter.billing != "excluded" %}


@pytest.mark.django_db
@given(renews=st.booleans(), days_left=st.none() | st.integers(-3, 3).filter(bool))
@example(renews=True, days_left=1)
@example(renews=False, days_left=1)
@example(renews=True, days_left=-1)
# Bought for good.
@example(renews=False, days_left=None)
def test_paid_time_left_keeps_an_account_from_being_warned(renews, days_left):
    with transaction.atomic(), override_settings(**ON):
        now = timezone.now()
        Subscription.objects.create(
            holder=_unused(AFTER),
            reference="transaction-1",
            product="pro",
            renews=renews,
            in_trial=False,
            billing_issue=False,
            expires_at=None if days_left is None else now + timedelta(days=days_left),
            last_event_at=now,
        )

        _sweep(0)

        assert _warnings() == (days_left is not None and days_left < 0)
        transaction.set_rollback(True)
{%- endif %}


@pytest.mark.django_db
@given(by_site=st.booleans(), on=st.booleans())
@example(by_site=True, on=False)
@example(by_site=True, on=True)
@example(by_site=False, on=False)
def test_the_site_switching_it_off_forgets_the_warnings_where_it_decides(by_site, on):
    with transaction.atomic(), override_settings(**ON):
        person = _unused(AFTER)
        _sweep(0)

        with override_settings(DELETE_INACTIVE="site" if by_site else True):
            SiteSettings.objects.create(delete_inactive=on)

        person.refresh_from_db()
        assert (person.inactivity_warning is None) is (by_site and not on)
        transaction.set_rollback(True)


# Each kind people see only while its feature is on, and the setting that says so.
SWITCHED = {
    "inactivity_warning": ("DELETE_INACTIVE", True, False),
{%- if cookiecutter.oauth_provider != "excluded" %}
    "application_reviewed": ("OAUTH_PROVIDER_MODE", "approval", "off"),
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    "token_created": ("PERSONAL_ACCESS_TOKENS_ENABLED", True, False),
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    "trial_ending": ("BILLING_ENABLED", True, False),
{%- endif %}
}


@pytest.mark.django_db
@given(off=st.sets(st.sampled_from(sorted(SWITCHED))))
@example(off=set())
@example(off=set(SWITCHED))
def test_people_see_a_kind_only_while_its_feature_is_on(off):
    switches = {setting: no if kind in off else yes for kind, (setting, yes, no) in SWITCHED.items()}
    with transaction.atomic(), override_settings(**switches):
        client = Client()
        client.force_login(_unused(0))

        kinds = {entry["kind"] for entry in client.get(api_path("notifications:kinds-list")).json()}

        assert kinds & set(SWITCHED) == set(SWITCHED) - off
        transaction.set_rollback(True)
