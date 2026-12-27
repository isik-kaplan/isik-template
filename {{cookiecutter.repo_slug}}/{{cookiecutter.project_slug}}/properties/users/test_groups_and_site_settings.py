"""Groups grant what they give, the settings ladder signs out exactly whom it shuts out, and each switch the
environment hands to the site settings is read from them."""

import datetime
import time
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from allauth.usersessions.models import UserSession
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.sessions.backends.db import SessionStore
from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction
from django.test import override_settings
from hypothesis import given
from hypothesis import strategies as st
from rest_framework.exceptions import PermissionDenied

from apps.common.links import api_path
from apps.users import site_decides as decides
from apps.users.api.serializers.group import GroupSerializer
from apps.users.deletion import SELF_DELETION, self_deletion
from apps.users.login_policy import admits
from apps.users.models.group import Group
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.permissions import VOCABULARY, Permission
from apps.users.second_factor_requirement import mfa_settings_are_valid
from conftest import give_authentication_records, versioned


NAMES = sorted(VOCABULARY.by_name)
GIVEN = st.sets(st.sampled_from(NAMES), max_size=len(NAMES))
POLICIES = st.sampled_from(list(SiteSettings.LoginPolicy))
RANKS = st.sampled_from([(False, False), (True, False), (False, True), (True, True)])
URL = api_path("users:site-settings-current")
MAIL = "apps.users.api.serializers.site_settings.tell_the_people_a_rung_signed_out.delay"


def _request(**rank):
    return SimpleNamespace(user=User.objects.create_user(email="actor@example.test", **rank))


@pytest.mark.django_db
@given(made=GIVEN, changed=st.none() | GIVEN, name=st.from_regex(r"[a-z]{1,12}", fullmatch=True))
def test_a_superuser_stores_exactly_the_permissions_a_group_is_given(made, changed, name):
    with transaction.atomic():
        context = {"request": _request(is_superuser=True)}
        created = GroupSerializer(data={"name": name, "permissions": sorted(made)}, context=context)
        assert created.is_valid(), created.errors
        group = created.save()
        data = {} if changed is None else {"permissions": sorted(changed)}
        updated = GroupSerializer(group, data=data, partial=True, context=context)
        assert updated.is_valid(), updated.errors
        updated.save()

        group = Group.objects.get(pk=group.pk)
        assert (str(group), group.permission_names) == (name, sorted(made if changed is None else changed))
        assert GroupSerializer(group).data["permissions"] == group.permission_names
        transaction.set_rollback(True)


@pytest.mark.django_db
@given(names=st.sets(st.sampled_from(NAMES), min_size=1))
def test_somebody_who_may_not_grant_gives_a_group_nothing(names):
    with transaction.atomic():
        context = {"request": _request(is_staff=True)}
        serializer = GroupSerializer(data={"name": "ops", "permissions": sorted(names)}, context=context)

        with pytest.raises(PermissionDenied):
            serializer.is_valid()
        transaction.set_rollback(True)


def _a_session_of(user):
    store = SessionStore()
    store["_auth_user_id"] = str(user.pk)
    store.create()
    UserSession.objects.create(user=user, session_key=store.session_key, ip="127.0.0.1")


@pytest.fixture
def proved(client, db):
    """A signed-in staff member who may change the settings and proved it just now; each example sets superuser."""
    person = User.objects.create_user(email="actor@example.test", is_staff=True)
    person.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_MANAGE_SITE_SETTINGS))
    client.force_login(person)
    session = client.session
    give_authentication_records(session, person, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()
    return person


@given(
    was=POLICIES,
    asked=POLICIES,
    people=st.lists(RANKS, max_size=4),
    mail=st.none() | st.booleans(),
    actor_is_superuser=st.booleans(),
)
def test_moving_the_ladder_signs_out_exactly_whom_it_newly_shuts_out(
    client, proved, was, asked, people, mail, actor_is_superuser
):
    with transaction.atomic():
        User.objects.filter(pk=proved.pk).update(is_superuser=actor_is_superuser)
        settings = SiteSettings.objects.create(login_policy=was)
        accounts = [
            User.objects.create_user(email=f"p{index}@example.test", is_staff=staff, is_superuser=superuser)
            for index, (staff, superuser) in enumerate(people)
        ]
        for account in accounts:
            _a_session_of(account)
        data = {"login_policy": asked, **({} if mail is None else {"mail_the_people_signed_out": mail})}

        with patch(MAIL) as delay:
            response = client.patch(URL, data, content_type="application/json", headers=versioned(settings))

        # Staff under the top rung are signed out themselves before they can lower it.
        admitted = actor_is_superuser or was != SiteSettings.LoginPolicy.SUPERUSERS
        allowed = actor_is_superuser or asked != SiteSettings.LoginPolicy.SUPERUSERS
        assert response.status_code == (403 if not admitted else 200 if allowed else 400)
        if admitted and allowed:
            # Sessions were made in a known state, so a move signs out everybody the new rung refuses.
            expected = 0 if asked == was else sum(not admits(account, asked) for account in accounts)
            assert response.json()["signed_out"] == expected
            assert delay.called is bool(expected and mail)
        transaction.set_rollback(True)


# Its own property, so every run reaches the mail: the one above draws it only now and then.
@given(asked=st.sampled_from([SiteSettings.LoginPolicy.STAFF, SiteSettings.LoginPolicy.SUPERUSERS]))
def test_raising_the_ladder_mails_whoever_it_signed_out_when_asked(client, proved, asked):
    with transaction.atomic():
        User.objects.filter(pk=proved.pk).update(is_superuser=True)
        settings = SiteSettings.objects.create()
        _a_session_of(User.objects.create_user(email="member@example.test"))

        with patch(MAIL) as delay:
            body = {"login_policy": asked, "mail_the_people_signed_out": True}
            response = client.patch(URL, body, content_type="application/json", headers=versioned(settings))

        assert (response.json()["signed_out"], delay.call_count) == (1, 1)
        transaction.set_rollback(True)


# Its own property, so every run reaches the refusal: the one above draws it only now and then.
@given(was=st.sampled_from([SiteSettings.LoginPolicy.EVERYONE, SiteSettings.LoginPolicy.STAFF]))
def test_staff_below_superuser_may_not_shut_out_everybody_but_superusers(client, proved, was):
    with transaction.atomic():
        settings = SiteSettings.objects.create(login_policy=was)
        body = {"login_policy": SiteSettings.LoginPolicy.SUPERUSERS}

        response = client.patch(URL, body, content_type="application/json", headers=versioned(settings))

        assert response.status_code == 400
        assert SiteSettings.current().login_policy == was
        transaction.set_rollback(True)


@given(was=st.sampled_from(SiteSettings.SignupPolicy), asked=st.sampled_from(SiteSettings.SignupPolicy))
def test_who_may_sign_up_is_kept_as_asked_unless_nobody_could_be_let_in_that_way(client, proved, was, asked):
    with transaction.atomic():
        settings = SiteSettings.objects.create(signup_policy=was)

        body = {"signup_policy": asked}
        response = client.patch(URL, body, content_type="application/json", headers=versioned(settings))

{%- if cookiecutter.invitations == "excluded" %}
        # Generated without invitations, nobody could ever carry one in.
        refused = asked == SiteSettings.SignupPolicy.INVITATIONS
{%- else %}
        refused = False
{%- endif %}
        assert response.status_code == (400 if refused else 200)
        assert SiteSettings.current().signup_policy == (was if refused else asked)
        transaction.set_rollback(True)


SITE = st.booleans()
RULES = st.sampled_from(list(SiteSettings.TwoFactorRequirement))
MODES = st.sampled_from(list(SiteSettings.ProviderMode))


@pytest.mark.django_db
@given(
    mfa_site=SITE,
    deletion_site=SITE,
    mode_site=SITE,
    rule=RULES,
    start=st.one_of(st.none(), st.dates(datetime.date(2026, 1, 1), datetime.date(2030, 1, 1))),
    pause=st.booleans(),
    deletes=st.booleans(),
    days=st.integers(1, 365),
    mode=MODES,
)
def test_each_switch_reads_the_site_settings_when_the_environment_leaves_it_to_them(
    mfa_site, deletion_site, mode_site, rule, start, pause, deletes, days, mode
):
    environment = {
        "MFA_REQUIRED": "site" if mfa_site else "staff",
        "MFA_REQUIRED_FROM": "2027-01-15",
        "MFA_PAUSE_TOKENS": True,
        "ACCOUNT_SELF_DELETION": "site" if deletion_site else False,
        "ACCOUNT_DELETION_AFTER_DAYS": 30,
        "OAUTH_PROVIDER_MODE": "site" if mode_site else "off",
        "UNCLEAR_BOUNCES": 3,
    }
    try:
        with transaction.atomic(), override_settings(**environment):
            SiteSettings.objects.create(
                mfa_required=rule,
                mfa_required_from=start,
                mfa_pause_tokens=pause,
                self_deletion=deletes,
                deletion_after_days=days,
                oauth_provider_mode=mode,
            )
            read = (
                decides.mfa_required(),
                decides.mfa_required_from(),
                decides.mfa_pause_tokens(),
                decides.self_deletion(),
                decides.deletion_after(),
                decides.oauth_provider_mode(),
            )
            expected = (
                rule if mfa_site else "staff",
                start if mfa_site else datetime.date(2027, 1, 15),
                pause if mfa_site else True,
                deletes if deletion_site else False,
                datetime.timedelta(days=days if deletion_site else 30),
                mode if mode_site else "off",
            )
            assert read == expected
            # Every field the environment fixes is named, with its value; the rest are the site's.
            assert [name for name, value in decides.fixed().items() if value is None] == [
                *(["mfa_required", "mfa_required_from", "mfa_pause_tokens"] if mfa_site else []),
                *(["self_deletion", "deletion_after_days"] if deletion_site else []),
                *(["oauth_provider_mode"] if mode_site else []),
            ]
            # The site's choices are all valid, so the startup check has nothing to look at.
            if mfa_site:
                assert mfa_settings_are_valid(None) == []
            transaction.set_rollback(True)
    finally:
        # The cache would otherwise keep the rolled-back row for the next example.
        cache.delete(SiteSettings.CACHE_KEY)


@given(value=st.one_of(st.sampled_from(sorted(SELF_DELETION)), st.text(max_size=8)))
def test_self_deletion_is_on_off_or_the_site_s_and_nothing_else_starts(value):
    known = value.strip().lower() in SELF_DELETION
    try:
        assert self_deletion(value) == SELF_DELETION[value.strip().lower()]
    except ImproperlyConfigured:
        assert not known
    else:
        assert known


@given(site=st.booleans(), field=st.sampled_from(["mfa_pause_tokens", "self_deletion", "deletion_after_days"]))
def test_a_field_the_environment_fixes_is_refused_and_one_left_to_the_site_is_kept(client, proved, site, field):
    # Never what a new row holds already, so a refused one is seen not to have been kept.
    default = SiteSettings._meta.get_field(field).default
    value = default + 1 if field == "deletion_after_days" else not default
    environment = (
        {"MFA_REQUIRED": "site" if site else "off"}
        if field == "mfa_pause_tokens"
        else {"ACCOUNT_SELF_DELETION": "site" if site else True}
    )
    try:
        with transaction.atomic(), override_settings(**environment):
            settings = SiteSettings.objects.create()
            body = {field: value, "mail_the_people_signed_out": False}
            response = client.patch(URL, body, content_type="application/json", headers=versioned(settings))

            assert (response.status_code, getattr(SiteSettings.current(), field) == value) == (
                (200, True) if site else (400, False)
            )
            transaction.set_rollback(True)
    finally:
        cache.delete(SiteSettings.CACHE_KEY)
