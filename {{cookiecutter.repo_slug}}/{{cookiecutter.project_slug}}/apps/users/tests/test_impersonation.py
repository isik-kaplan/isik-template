"""Support signing in as somebody: who may, as whom, what it leaves in the history, what the person is told, and
what support may not do meanwhile."""

from importlib import import_module

import pytest
from allauth.usersessions.models import UserSession
from django.conf import settings as django_settings
from django.contrib.auth import BACKEND_SESSION_KEY
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType
from django.test import RequestFactory

from apps.common.links import api_path
from apps.common.middleware.history import HistoryContextMiddleware
from apps.impersonation.models import SupportSession
from apps.notifications.models import Notice
from apps.users.impersonation import (
    HINT_COOKIE,
    IMPERSONATOR_SESSION_KEY,
    STASH_SESSION_KEY,
    end_on_sign_out,
    impersonator_pk,
    refusal,
    start,
    stop,
)
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.tests.conftest import PASSWORD


def _grant(user, *names):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    user.user_permissions.add(*PermissionRow.objects.filter(content_type=sentinel, codename__in=names))


START = api_path("users:impersonation-list")
STOP = api_path("users:impersonation-stop")


def _impersonate(client, user):
    return client.post(START, {"user": str(user.pk)}, content_type="application/json")


ME = api_path("users:users-me")


@pytest.fixture
def support(signed_in):
    _grant(signed_in, Permission.USERS_IMPERSONATE_USER)
    signed_in.is_staff = True
    signed_in.save()
    return signed_in


@pytest.fixture
def proven(support, headless):
    headless.prove()
    return support


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test", password=PASSWORD, first_name="Bob")


@pytest.mark.django_db
def test_support_signs_in_as_somebody_keeping_who_they_are_and_comes_back(client, proven, bob, audited):
    response = _impersonate(client, bob)

    assert response.status_code == 204
    assert response.cookies[HINT_COOKIE].value == "1"
    me = client.get(ME).json()
    assert me["id"] == str(bob.pk)
    assert me["impersonated_by"] == {"id": str(proven.pk), "label": "alice"}
    record = SupportSession.objects.get()
    assert (record.user, record.impersonator, record.impersonator_label) == (bob, proven, "alice")
    assert record.ended_at is None
    # Written after request.user became bob, yet it names the staff member.
    inserted = SupportSession.pgh_event_model.objects.get(pgh_obj=record, pgh_label="insert")
    assert inserted.pgh_context.metadata["impersonator"] == str(proven.pk)
    # Not bob's own sign-in: his last login stays as it was.
    bob.refresh_from_db()
    assert bob.last_login is None
    assert record.user_session.user == bob

    stopped = client.delete(STOP)

    assert stopped.status_code == 200
    assert stopped.json() == {"user": str(bob.pk)}
    assert stopped.cookies[HINT_COOKIE].value == ""
    assert client.get(ME).json()["id"] == str(proven.pk)
    record.refresh_from_db()
    assert record.ended_at is not None
    assert not UserSession.objects.filter(user=bob).exists()
    assert [(line["event"], line["user"], line["impersonator"]) for line in audited] == [
        ("impersonation.started", str(bob.pk), str(proven.pk)),
        ("impersonation.stopped", str(bob.pk), str(proven.pk)),
    ]


@pytest.mark.django_db
def test_stopping_when_nobody_is_impersonated_is_not_found(client, signed_in):
    assert client.delete(STOP).status_code == 404


@pytest.mark.django_db
def test_a_staff_member_deactivated_meanwhile_is_not_signed_back_in(client, proven, bob):
    _impersonate(client, bob)
    User.objects.filter(pk=proven.pk).update(is_active=False)

    assert client.delete(STOP).status_code == 404
    assert client.get(ME).json()["id"] == str(bob.pk)


@pytest.mark.django_db
def test_stopping_gives_back_the_staff_members_own_session_and_ends_only_its_support_session(client, proven, bob):
    client.force_login(proven, backend=django_settings.AUTHENTICATION_BACKENDS[1])
    session = client.session
    session["kept"] = "theirs"
    session.save()
    _impersonate(client, bob)
    elsewhere = SupportSession.objects.create(user=bob, impersonator=proven, impersonator_label="alice")
    session = client.session
    assert session[BACKEND_SESSION_KEY] == django_settings.AUTHENTICATION_BACKENDS[1]
    # Only what was kept aside says how the staff member signed in.
    session[BACKEND_SESSION_KEY] = django_settings.AUTHENTICATION_BACKENDS[0]
    session.save()

    assert client.delete(STOP).status_code == 200

    session = client.session
    assert (session["kept"], session[BACKEND_SESSION_KEY]) == ("theirs", django_settings.AUTHENTICATION_BACKENDS[1])
    elsewhere.refresh_from_db()
    assert elsewhere.ended_at is None


@pytest.mark.django_db
def test_a_session_without_the_staff_members_own_kept_aside_still_stops(client, proven, bob):
    _impersonate(client, bob)
    session = client.session
    del session[STASH_SESSION_KEY]
    session.save()

    assert client.delete(STOP).status_code == 200
    assert client.get(ME).json()["id"] == str(proven.pk)


@pytest.mark.django_db
def test_a_session_naming_no_backend_starts_and_stops_with_the_first(rf, support, bob):
    request = rf.post("/")
    request.session = import_module(django_settings.SESSION_ENGINE).SessionStore()
    request.user = support
    first = django_settings.AUTHENTICATION_BACKENDS[0]

    start(request, bob)

    assert (request.user, request.session[BACKEND_SESSION_KEY]) == (bob, first)
    assert stop(request) == bob
    assert (request.user, request.session[BACKEND_SESSION_KEY]) == (support, first)


@pytest.mark.django_db
def test_starting_asks_for_proof_first(client, support, bob):
    response = _impersonate(client, bob)

    assert response.status_code == 403
    assert response.json()["code"] == "reauthentication_required"
    assert not SupportSession.objects.exists()


@pytest.mark.django_db
def test_without_the_permission_nobody_may_start(client, signed_in, headless, bob):
    headless.prove()

    assert _impersonate(client, bob).status_code == 403


@pytest.mark.django_db
def test_switched_off_nobody_may_start(client, proven, bob, impersonation_off):
    assert _impersonate(client, bob).status_code == 403


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("whom", "message"),
    [
        ("self", "You are already signed in as yourself."),
        ("superuser", "Nobody may sign in as a superuser, or as somebody who may sign in as others."),
        ("another_support", "Nobody may sign in as a superuser, or as somebody who may sign in as others."),
        ("inactive", "A deactivated account can't be signed in as."),
    ],
)
def test_nobody_climbs_or_signs_in_as_themselves_or_the_deactivated(client, support, bob, whom, message):
    if whom == "self":
        target = support
    elif whom == "superuser":
        target = User.objects.create_superuser(email="root@example.test", password=PASSWORD, username="root")
    else:
        target = bob
        if whom == "another_support":
            _grant(bob, Permission.USERS_IMPERSONATE_USER)
        else:
            bob.is_active = False
            bob.save()

    # Refused before any proof is asked for, since whom they may not sign in as is knowable without one.
    response = _impersonate(client, target)

    assert response.status_code == 400
    assert not SupportSession.objects.exists()
    assert refusal(support, target) == message


@pytest.mark.django_db
def test_the_person_is_told_and_sees_the_session_marked(client, proven, bob):
    _impersonate(client, bob)

    notice = Notice.objects.get(kind__name="support_session_started")
    assert notice.snapshot == {"user": str(bob.pk), "impersonator_label": "alice"}
    (listed,) = client.get(api_path("users:users-support-sessions")).json()
    session = UserSession.objects.get(user=bob)
    assert (listed["impersonator_label"], listed["session"], listed["ended_at"]) == ("alice", session.pk, None)


@pytest.mark.django_db
def test_what_support_changes_meanwhile_is_theirs_in_the_history(client, proven, bob):
    _impersonate(client, bob)

    # The language, which every name requirement lets a person change.
    response = client.patch(ME, {"language": "en"}, content_type="application/json", headers=_version(client))

    assert response.status_code == 200
    events = client.get(api_path("users:users-history", bob.pk), {"action": "update"}).json()["results"]
    changed = next(event for event in events if "language" in (event["changes"] or {}))
    assert changed["support_by"] == "alice"


@pytest.mark.django_db
def test_the_session_support_opens_is_not_logged_as_the_persons_own_sign_in(client, proven, bob):
    _impersonate(client, bob)

    rows = client.get(f"/v0/users/{bob.pk}/history/", {"part": ["session", "support_session"]}).json()["results"]

    assert {row["part"] for row in rows} == {"session", "support_session"}
    assert {row["support_by"] for row in rows if row["part"] == "session"} == {"alice"}


def _version(client):
    return {"If-Match": client.get(ME).headers["ETag"]}


@pytest.mark.django_db
def test_the_persons_own_changes_name_nobody_from_support(client, signed_in):
    client.patch(ME, {"language": "en"}, content_type="application/json", headers=_version(client))

    events = client.get(api_path("users:users-history", signed_in.pk), {"action": "update"}).json()["results"]
    assert {event["support_by"] for event in events} == {None}


@pytest.mark.django_db
def test_the_hint_cookie_lives_where_the_session_does(client, settings, proven, bob):
    """The web reads it on every host the session reaches, so it shares the session cookie's domain."""
    settings.SESSION_COOKIE_DOMAIN = ".example.test"
    settings.SESSION_COOKIE_SECURE = True

    hint = _impersonate(client, bob).cookies[HINT_COOKIE]
    cleared = client.delete(STOP).cookies[HINT_COOKIE]

    assert (hint["domain"], hint["secure"], hint["samesite"]) == (".example.test", True, "Lax")
    assert (cleared.value, cleared["domain"]) == ("", ".example.test")


@pytest.mark.django_db
def test_starting_needs_a_person_to_sign_in_as(client, proven):
    response = client.post(START, {"user": "nobody"}, content_type="application/json")

    assert response.status_code == 400
    assert not SupportSession.objects.exists()


@pytest.mark.django_db
def test_support_may_not_do_what_asks_for_proof_meanwhile(client, proven, bob, headless):
    _impersonate(client, bob)

    # Their own proof doesn't carry over: support can't prove they are bob, and must not change his password.
    password = headless.call(
        "POST", "account:change_password", {"current_password": PASSWORD, "new_password": "a-whole-new-password"}
    )
    deletion = client.post(api_path("users:account-deletion"))

    assert password.status_code == 403
    assert password.json()["errors"] == [
        {"code": "impersonating", "message": "Not while signed in as somebody else for support."}
    ]
    assert deletion.status_code == 403
    assert (deletion.json()["code"], deletion.json()["detail"]) == (
        "impersonating",
        "Not while signed in as somebody else for support.",
    )


@pytest.mark.django_db
def test_signing_out_meanwhile_ends_the_support_session(client, proven, bob):
    _impersonate(client, bob)
    request = RequestFactory().get("/")
    request.session = client.session

    end_on_sign_out(sender=None, request=request, user=bob)

    ended_at = SupportSession.objects.get().ended_at
    assert ended_at is not None
    # Signing out again, or without impersonating or a session at all, touches nothing.
    end_on_sign_out(sender=None, request=request, user=bob)
    end_on_sign_out(sender=None, request=None, user=bob)
    end_on_sign_out(sender=None, request=RequestFactory().get("/"), user=bob)
    assert SupportSession.objects.get().ended_at == ended_at
    assert impersonator_pk(RequestFactory().get("/")) is None


@pytest.mark.django_db
def test_the_history_context_names_the_staff_member_beside_the_account(rf, bob):
    request = rf.get("/")
    request.user = bob
    request.session = {IMPERSONATOR_SESSION_KEY: "staff-pk"}
    middleware = HistoryContextMiddleware(lambda request: None)

    context = middleware.get_context(request)

    assert (context["user"], context["impersonator"]) == (bob.pk, "staff-pk")
    request.session = {}
    assert "impersonator" not in middleware.get_context(request)


@pytest.mark.django_db
def test_a_change_by_somebody_from_support_since_deleted_names_nobody(client, proven, bob):
    _impersonate(client, bob)
    client.patch(ME, {"language": "en"}, content_type="application/json", headers=_version(client))
    client.delete(STOP)
    support_pk = proven.pk
    client.logout()
    User.objects.filter(pk=support_pk).delete()
    reader = User.objects.create_user(username="reader", email="reader@example.test", is_staff=True)
    client.force_login(reader)

    events = client.get(api_path("users:users-history", bob.pk), {"action": "update"}).json()["results"]
    assert {event["support_by"] for event in events} == {None}


@pytest.mark.django_db
def test_two_changes_by_one_staff_member_both_name_them(client, proven, bob):
    _impersonate(client, bob)
    client.patch(ME, {"language": "en"}, content_type="application/json", headers=_version(client))
    client.patch(ME, {"language": ""}, content_type="application/json", headers=_version(client))
    client.delete(STOP)

    events = client.get(api_path("users:users-history", bob.pk), {"action": "update"}).json()["results"]
    by = [event["support_by"] for event in events if event["support_by"]]
    assert len(by) == 2 and len(set(by)) == 1


@pytest.mark.django_db
def test_the_refusal_itself_names_a_switch_turned_off_and_a_missing_permission(settings, bob):
    actor = User.objects.create_user(username="actor", email="actor@example.test", is_staff=True)

    assert refusal(actor, bob) == "You may not sign in as somebody else."
    settings.IMPERSONATION_ENABLED = False
    assert refusal(actor, bob) == "Signing in as somebody else is switched off."


@pytest.mark.django_db
def test_a_support_sessions_history_keeps_no_session_key(client, proven, bob):
    _impersonate(client, bob)
    key = client.session.session_key

    events = SupportSession.pgh_event_model.objects.values()

    assert events and all(key not in map(str, event.values()) for event in events)
