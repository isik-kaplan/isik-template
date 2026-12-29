from datetime import timedelta

import pytest
from django.conf import settings
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.auth.signals import user_logged_in
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ImproperlyConfigured
from django.core.management import call_command
from django.db import transaction
from django.test import Client, override_settings
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.accounts.deletion import request_deletion

from apps.common.links import api_path
from apps.notifications.models import Notice
{%- if cookiecutter.oauth_provider != "excluded" %}
from apps.oauth_provider.models import Application
from apps.oauth_provider.services import AccessToken, RefreshToken
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.tokens.models import PersonalAccessToken
{%- endif %}
from apps.users.deletion import DELETION_BACKENDS, deletion_backend
from apps.users.models.user import User
from apps.users.permissions import Permission
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.tests.conftest import PASSWORD, Headless


MODES = st.sampled_from(sorted(DELETION_BACKENDS))
DELETION = api_path("users:account-deletion")


def deleting_by(mode):
    """The settings with `mode`'s backend, as ACCOUNTS__DELETION would name it."""
    accounts = {**settings.ISIK["DJANGO"]["ACCOUNTS"], "DELETION_BACKEND": deletion_backend(mode)}
    return override_settings(ISIK={**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "ACCOUNTS": accounts}})


@given(name=st.one_of(MODES, st.text(max_size=12)))
def test_a_name_is_one_of_the_backends_or_startup_fails(name):
    if name in DELETION_BACKENDS:
        assert deletion_backend(name) == DELETION_BACKENDS[name]
    else:
        with pytest.raises(ImproperlyConfigured):
            deletion_backend(name)


# None: never asked. Otherwise minutes from now until it is due, so zero and below are due already.
DUE_IN = st.one_of(st.none(), st.integers(min_value=-3, max_value=3))


@pytest.mark.django_db
@example(mode="erase", due_in=[None, 0, 1])
@example(mode="anonymize", due_in=[None, 0, 1])
@given(mode=MODES, due_in=st.lists(DUE_IN, min_size=1, max_size=3))
def test_the_sweep_takes_exactly_the_accounts_whose_time_has_come_as_the_mode_says(mode, due_in):
    with transaction.atomic():
        now = timezone.now()
        people = [User.objects.create_user(email=f"person-{n}@example.test") for n in range(len(due_in))]
        for person, minutes in zip(people, due_in, strict=True):
            if minutes is not None:
                request_deletion(person)
                User.objects.filter(pk=person.pk).update(deletes_at=now + timedelta(minutes=minutes))

        with deleting_by(mode):
            call_command("delete_due_accounts")

        for person, minutes in zip(people, due_in, strict=True):
            left = User.objects.filter(pk=person.pk).first()
            if minutes is None or minutes > 0:
                assert left.email == person.email
            elif mode == "erase":
                assert left is None
            else:
                assert (left.email, left.is_active) == (f"deleted-{person.pk}@example.invalid", False)
        transaction.set_rollback(True)
{%- if cookiecutter.oauth_provider == "excluded" and cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
@given(tokens=st.integers(min_value=0, max_value=2))
def test_asking_leaves_no_token_of_theirs_working_and_everybody_elses(tokens):
    with transaction.atomic():
        person, other = (User.objects.create_user(email=f"{name}@example.test") for name in ("person", "other"))
        for n in range(tokens):
            make_token(user=person, scopes=[], name=f"token {n}")
        make_token(user=other, scopes=[], name="theirs")

        request_deletion(person)

        assert not PersonalAccessToken.objects.filter(user=person).exists()
        assert PersonalAccessToken.objects.filter(user=other).count() == 1
        transaction.set_rollback(True)
{%- elif cookiecutter.oauth_provider != "excluded" %}


@pytest.mark.django_db
@given(
    tokens=st.integers(min_value=0, max_value=2),
    applications=st.integers(min_value=0, max_value=2),
    refreshed=st.booleans(),
)
def test_asking_leaves_no_token_of_theirs_working_and_everybody_elses(tokens, applications, refreshed):
    with transaction.atomic():
        person, other = (User.objects.create_user(email=f"{name}@example.test") for name in ("person", "other"))
        later = timezone.now() + timedelta(hours=1)
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        for n in range(tokens):
            make_token(user=person, scopes=[], name=f"token {n}")
{%- endif %}
        for n in range(applications):
            application = Application.objects.create(
                name=f"app {n}",
                user=other,
                client_type=Application.CLIENT_PUBLIC,
                authorization_grant_type=Application.GRANT_AUTHORIZATION_CODE,
                redirect_uris="https://app.example.test/callback",
            )
            for holder in (person, other):
                token = f"{n}-{holder.pk}"
                access = AccessToken.objects.create(user=holder, application=application, token=token, expires=later)
                if refreshed:
                    RefreshToken.objects.create(
                        user=holder, application=application, token=f"r-{token}", access_token=access
                    )
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        make_token(user=other, scopes=[], name="theirs")
{%- endif %}

        request_deletion(person)
{%- if cookiecutter.personal_access_tokens != "excluded" %}

        assert not PersonalAccessToken.objects.filter(user=person).exists()
{%- endif %}
        assert not AccessToken.objects.filter(user=person).exists()
        assert not RefreshToken.objects.filter(user=person, revoked__isnull=True).exists()
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        assert PersonalAccessToken.objects.filter(user=other).count() == 1
{%- endif %}
        assert AccessToken.objects.filter(user=other).count() == applications
        transaction.set_rollback(True)
{%- endif %}


@pytest.mark.django_db
@given(pending=st.booleans())
def test_signing_in_cancels_a_pending_deletion_and_says_so_only_then(pending):
    with transaction.atomic():
        person = User.objects.create_user(email="person@example.test")
        if pending:
            request_deletion(person)

        user_logged_in.send(sender=User, request=None, user=person)

        person.refresh_from_db()
        assert person.deletes_at is None
        cancelled = Notice.objects.filter(kind__name="deletion_cancelled", snapshot__user=str(person.pk))
        assert cancelled.exists() == pending
        transaction.set_rollback(True)


@pytest.mark.django_db
@given(proven=st.booleans(), mode=MODES)
def test_only_a_fresh_proof_schedules_it_and_the_page_is_told_the_mode(proven, mode):
    with transaction.atomic():
        person = User.objects.create_user(email="person@example.test", password=PASSWORD)
        client = Client()
        client.force_login(person)
        if proven:
            Headless(client).prove()

        with override_settings(ACCOUNT_DELETION=mode):
            described = client.get(DELETION).json()
        asked = client.post(DELETION)

        assert described["deletion_mode"] == mode
        assert asked.status_code == (202 if proven else 403)
        person.refresh_from_db()
        assert (person.deletes_at is not None) == proven
        transaction.set_rollback(True)


@pytest.mark.django_db
@given(proven=st.booleans(), on=st.booleans())
def test_a_person_asks_only_while_self_deletion_is_on_and_the_page_is_told_which(proven, on):
    with transaction.atomic():
        person = User.objects.create_user(email="person@example.test", password=PASSWORD)
        client = Client()
        client.force_login(person)
        if proven:
            Headless(client).prove()

        with override_settings(ACCOUNT_SELF_DELETION=on):
            described = client.get(DELETION).json()
            asked = client.post(DELETION)

        assert described["self_deletion"] is on
        assert asked.status_code == (202 if proven and on else 403)
        # Switched off, nobody is sent to prove who they are for nothing.
        assert asked.has_header("X-Reauthentication-Required") is (on and not proven)
        person.refresh_from_db()
        assert (person.deletes_at is not None) == (proven and on)
        transaction.set_rollback(True)


@pytest.mark.django_db
# Each way through, every run: a refusal for each reason, and a superuser deleting a superuser.
@example(target="plain", may=True, superuser=False, proven=True, mode="erase")
@example(target="plain", may=True, superuser=False, proven=True, mode="anonymize")
@example(target="self", may=True, superuser=True, proven=True, mode="erase")
@example(target="root", may=True, superuser=False, proven=True, mode="erase")
@example(target="root", may=False, superuser=True, proven=True, mode="anonymize")
@example(target="plain", may=True, superuser=False, proven=False, mode="erase")
@example(target="plain", may=False, superuser=False, proven=True, mode="erase")
@given(
    target=st.sampled_from(["plain", "self", "root"]),
    may=st.booleans(),
    superuser=st.booleans(),
    proven=st.booleans(),
    mode=MODES,
)
def test_staff_delete_only_somebody_else_below_them_after_a_proof_as_the_mode_says(
    target, may, superuser, proven, mode
):
    with transaction.atomic():
        actor = User.objects.create_user(email="actor@example.test", password=PASSWORD, is_superuser=superuser)
        if may:
            sentinel = ContentType.objects.get_for_model(PermissionRow)
            actor.user_permissions.add(
                *PermissionRow.objects.filter(content_type=sentinel, codename=Permission.USERS_DELETE_USER)
            )
        if target == "self":
            person = actor
        else:
            person = User.objects.create_user(email="person@example.test", is_superuser=target == "root")
        client = Client()
        client.force_login(actor)
        if proven:
            Headless(client).prove()

        with deleting_by(mode):
            response = client.delete(f"/v0/users/{person.pk}/account/")

        holds = may or superuser
        refused = target == "self" or (target == "root" and not superuser)
        deleted = holds and proven and not refused
        assert response.status_code == (204 if deleted else 400 if holds and refused else 403)
        left = User.objects.filter(pk=person.pk).first()
        if not deleted:
            assert left.email == person.email
        elif mode == "erase":
            assert left is None
        else:
            assert (left.email, left.is_active) == (f"deleted-{person.pk}@example.invalid", False)
        transaction.set_rollback(True)
