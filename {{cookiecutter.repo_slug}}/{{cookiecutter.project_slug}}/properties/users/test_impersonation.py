"""Support signing in as somebody, drawn: who may as whom, with a proof or without, what the person's account shows
meanwhile, and the two ways back - stopping, or signing out."""

import pytest
from allauth.account.models import EmailAddress
from allauth.usersessions.models import UserSession
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import api_path
from apps.impersonation.models import SupportSession
from apps.users.impersonation import refusal
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.tests.conftest import PASSWORD, Headless


START = api_path("users:impersonation-list")
STOP = api_path("users:impersonation-stop")
ME = api_path("users:users-me")


def _grant(user, *names):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    user.user_permissions.add(*PermissionRow.objects.filter(content_type=sentinel, codename__in=names))


def _person(username, number, **fields):
{%- if cookiecutter.phone == "required" %}
    fields.update(phone=f"+1415555{number:04d}", phone_verified=True)
{%- endif %}
    user = User.objects.create_user(username=username, email=f"{username}@example.test", password=PASSWORD, **fields)
    EmailAddress.objects.create(user=user, email=user.email, verified=True, primary=True)
    return user


def _target(kind, actor):
    if kind == "self":
        return actor
    if kind == "superuser":
        return _person("root", 2, is_superuser=True, is_staff=True)
    target = _person("bob", 3, is_active=kind != "inactive", first_name="Bob")
    if kind == "holder":
        _grant(target, Permission.USERS_IMPERSONATE_USER)
    return target


@pytest.mark.django_db
@example(kind="self", enabled=True, holds=True, proven=True, ending="stop")
@example(kind="superuser", enabled=True, holds=True, proven=True, ending="stop")
@example(kind="holder", enabled=True, holds=True, proven=True, ending="stop")
@example(kind="inactive", enabled=True, holds=True, proven=True, ending="stop")
@example(kind="plain", enabled=True, holds=True, proven=True, ending="stop")
@example(kind="plain", enabled=True, holds=True, proven=True, ending="sign out")
@example(kind="plain", enabled=True, holds=False, proven=True, ending="stop")
@example(kind="plain", enabled=False, holds=True, proven=True, ending="stop")
@example(kind="plain", enabled=True, holds=True, proven=False, ending="stop")
@given(
    kind=st.sampled_from(["plain", "self", "superuser", "holder", "inactive"]),
    enabled=st.booleans(),
    holds=st.booleans(),
    proven=st.booleans(),
    ending=st.sampled_from(["stop", "sign out"]),
)
def test_support_signs_in_as_somebody_only_as_it_may_and_comes_back(
    client, settings, kind, enabled, holds, proven, ending
):
    settings.IMPERSONATION_ENABLED = enabled
    with transaction.atomic():
        actor = _person("alice", 1, is_staff=True)
        if holds:
            _grant(actor, Permission.USERS_IMPERSONATE_USER)
        target = _target(kind, actor)
        client.force_login(actor)
        if proven:
            Headless(client).prove()

        response = client.post(START, {"user": str(target.pk)}, content_type="application/json")

        refused = refusal(User.objects.get(pk=actor.pk), User.objects.get(pk=target.pk))
        if refused is not None:
            assert response.status_code in (400, 403, 404)
        elif not proven:
            # Asked for a proof first, which the web app turns into the prove page.
            assert response.status_code == 403
            assert response.headers["X-Reauthentication-Required"] == "1"
        else:
            assert response.status_code == 204
            assert client.get(ME).json()["impersonated_by"] == {"id": str(actor.pk), "label": "alice"}
            # What support changes meanwhile names them in the person's history.
            version = {"If-Match": client.get(ME).headers["ETag"]}
            client.patch(ME, {"first_name": "Robert"}, content_type="application/json", headers=version)
            # A second change by the same person: their name is looked up once for the whole history.
            version = {"If-Match": client.get(ME).headers["ETag"]}
            client.patch(ME, {"last_name": "Roe"}, content_type="application/json", headers=version)
            events = client.get(api_path("users:users-history", target.pk), {"action": "update"}).json()["results"]
            assert len(events) == 2
            assert {event["support_by"] for event in events} == {"alice"}
            (listed,) = client.get(api_path("users:users-support-sessions")).json()
            assert listed["session"] == UserSession.objects.get(session_key=client.session.session_key).pk
            # What asks for proof is refused, with the support session's own code.
            assert client.post(api_path("users:account-deletion")).json()["code"] == "impersonating"
            changed = Headless(client).call(
                "POST", "account:change_password", {"current_password": PASSWORD, "new_password": "a-new-pass-word"}
            )
            assert changed.json()["errors"][0]["code"] == "impersonating"
            if ending == "stop":
                assert client.delete(STOP).json() == {"user": str(target.pk)}
                assert client.get(ME).json()["id"] == str(actor.pk)
                # Being nobody else already, there is nothing to stop.
                assert client.delete(STOP).status_code == 404
            else:
                client.logout()
            assert SupportSession.objects.get().ended_at is not None
        client.logout()
        transaction.set_rollback(True)
