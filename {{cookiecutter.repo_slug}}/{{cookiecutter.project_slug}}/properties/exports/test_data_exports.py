"""Copies of people's data: who may ask when, who may download, what a copy holds, and what is told of it."""

import json
import zipfile
from datetime import timedelta

import pytest
from allauth.mfa.models import Authenticator
{%- if cookiecutter.social_login != "excluded" %}
from allauth.socialaccount.models import SocialAccount
{%- endif %}
from allauth.usersessions.models import UserSession
from django.conf import settings
from django.contrib.auth.models import Permission as PermissionRow
{%- if cookiecutter.__attachments != "excluded" %}
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
{%- endif %}
from django.db import transaction
from django.test import Client, override_settings
from django.utils import timezone, translation
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.exports.backends import Zip
from isik.django.apps.exports.bases import ExportStatus
from isik.django.apps.exports.checks import export_problems
from isik.django.apps.exports.exporting import ExportRefused, build_export, request_export
from isik.django.apps.notifications.kinds import rendered, text_of
{%- if cookiecutter.oauth_provider != "excluded" %}
from oauth2_provider.models import get_access_token_model, get_application_model, get_refresh_token_model
{%- endif %}

{% if cookiecutter.__attachments != "excluded" -%}
from apps.attachments.models import Attachment
{% endif -%}
from apps.common.links import api_path
{%- if cookiecutter.legal_documents != "excluded" %}
from apps.documents.models import Acceptance
from apps.documents.tests.conftest import published
{%- endif %}
from apps.exports import asking
from apps.exports.models import DataExport
{%- if cookiecutter.impersonation != "excluded" %}
from apps.impersonation.models import SupportSession
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
from apps.invitations.models import DirectInvitation
{%- endif %}
from apps.notifications.models import Notice
from apps.users.models.group import Group
from apps.users.models.user import User
from apps.users.permissions import Permission
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.tests.conftest import PASSWORD, Headless


OWN = api_path("exports:data-export-standing")
STATUSES = st.sampled_from([status.value for status in ExportStatus])


def _of(person):
    return api_path("exports:users-data-export-standing", person.pk)


def _download(export):
    return api_path("exports:data-export-download", export.pk)


def _person(name, **fields):
    return User.objects.create_user(email=f"{name}@example.test", password=PASSWORD, **fields)


def _client(person, *, proven=False):
    client = Client()
    client.force_login(person)
    if proven:
        Headless(client).prove()
    return client


def _export(person, status, *, staff=None, asked=timedelta(0), kept=timedelta(days=1)):
    now = timezone.now()
    export = DataExport.objects.create(
        user=person,
        asked_by=staff,
        by_staff=staff is not None,
        status=status,
        file="exports/a.zip" if status == "ready" else "",
        ready_at=now if status in ("ready", "expired") else None,
        expires_at=now + kept if status in ("ready", "expired") else None,
    )
    DataExport.objects.filter(pk=export.pk).update(created_at=now - asked)
    export.refresh_from_db()
    return export


@pytest.mark.django_db
# Each way through, every run: let, and refused by each rule, at its boundary.
@example(on=True, proven=True, status=None, days_ago=0, every=1)
@example(on=True, proven=False, status=None, days_ago=0, every=1)
@example(on=False, proven=True, status=None, days_ago=0, every=1)
@example(on=True, proven=True, status="queued", days_ago=5, every=1)
@example(on=True, proven=True, status="building", days_ago=5, every=1)
@example(on=True, proven=True, status="ready", days_ago=1, every=1)
@example(on=True, proven=True, status="ready", days_ago=1, every=2)
@example(on=True, proven=True, status="failed", days_ago=0, every=2)
@example(on=True, proven=True, status="ready", days_ago=0, every=0)
@given(
    on=st.booleans(),
    proven=st.booleans(),
    status=st.one_of(st.none(), STATUSES),
    days_ago=st.integers(0, 4),
    every=st.integers(0, 4),
)
def test_a_person_asks_only_while_it_is_on_proved_and_not_too_soon(on, proven, status, days_ago, every):
    with transaction.atomic(), override_settings(DATA_EXPORT=on, DATA_EXPORT_EVERY_DAYS=every):
        person = _person("person")
        if status:
            _export(person, status, asked=timedelta(days=days_ago))
        client = _client(person, proven=proven)

        described, asked = client.get(OWN).json(), client.post(OWN)

        under_way = status in ("queued", "building")
        # A failed one never counts; a day is over at its last moment.
        early = status not in (None, "failed") and days_ago < every
        assert described["enabled"] is on
        assert (described["next_at"] is not None) == early
        if not on:
            assert asked.status_code == 403
            assert asked.json()["detail"] == "Downloading your data is switched off here."
        elif under_way or early:
            assert asked.status_code == 409
            assert asked.json()["code"] == ("in_progress" if under_way else "too_soon")
            assert asked.json()["retry_at"] == (None if under_way else described["next_at"])
        else:
            assert asked.status_code == (202 if proven else 403)
            assert asked.has_header("X-Reauthentication-Required") is not proven
        assert DataExport.objects.count() == bool(status) + (asked.status_code == 202)
        transaction.set_rollback(True)


@pytest.mark.django_db
@example(status="ready", mine=True, by_staff=False, on=True, kept=1)
@example(status="ready", mine=True, by_staff=False, on=True, kept=0)
@example(status="ready", mine=True, by_staff=False, on=False, kept=1)
@example(status="ready", mine=True, by_staff=True, on=False, kept=1)
@example(status="ready", mine=False, by_staff=False, on=True, kept=1)
@example(status="failed", mine=True, by_staff=False, on=True, kept=1)
@example(status="failed", mine=True, by_staff=True, on=True, kept=1)
@example(status="building", mine=True, by_staff=True, on=False, kept=1)
@example(status="expired", mine=True, by_staff=False, on=True, kept=1)
@given(status=STATUSES, mine=st.booleans(), by_staff=st.booleans(), on=st.booleans(), kept=st.integers(0, 3))
def test_one_is_listed_while_it_matters_and_downloaded_by_its_person_alone(status, mine, by_staff, on, kept):
    with transaction.atomic(), override_settings(DATA_EXPORT=on):
        person, other = _person("person"), _person("other")
        export = _export(
            person if mine else other, status, staff=other if by_staff else None, kept=timedelta(minutes=kept)
        )
        client = _client(person)

        listed = [each["id"] for each in client.get(OWN).json()["exports"]]
        response = client.get(_download(export))

        theirs = mine and (on or by_staff)
        downloadable = theirs and status == "ready" and kept > 0
        # A failure of staff's is staff's to see.
        shown = downloadable or (theirs and (status in ("queued", "building") or (status == "failed" and not by_staff)))
        assert (listed == [str(export.pk)]) is shown
        assert response.status_code == (200 if downloadable else 404)
        if downloadable:
            assert response["Cache-Control"] == "private, no-store"
            assert response["Content-Disposition"].endswith(f'"export-{export.ready_at.date()}.zip"')
        transaction.set_rollback(True)


@pytest.mark.django_db
def test_an_id_that_only_looks_like_one_is_not_found():
    client = _client(_person("person"))

    assert client.get(f"{OWN}{'-' * 36}/download/").status_code == 404


@pytest.mark.django_db
def test_a_ready_one_with_no_file_left_is_not_found():
    person = _person("person")
    export = _export(person, "ready")
    DataExport.objects.filter(pk=export.pk).update(file="")

    assert _client(person).get(_download(export)).status_code == 404


@pytest.mark.django_db
@example(may=True, proven=True, target="other", status=None, on=False)
@example(may=True, proven=False, target="other", status=None, on=True)
@example(may=False, proven=True, target="other", status=None, on=True)
@example(may=True, proven=True, target="self", status=None, on=True)
@example(may=True, proven=True, target="inactive", status=None, on=True)
@example(may=True, proven=True, target="other", status="building", on=True)
@example(may=True, proven=True, target="other", status="ready", on=True)
@given(
    may=st.booleans(),
    proven=st.booleans(),
    target=st.sampled_from(["other", "self", "inactive"]),
    status=st.one_of(st.none(), STATUSES),
    on=st.booleans(),
)
def test_staff_have_one_prepared_only_for_somebody_else_who_can_sign_in(may, proven, target, status, on):
    with transaction.atomic(), override_settings(DATA_EXPORT=on):
        staff = _person("staff")
        if may:
            staff.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_EXPORT_USER))
        person = staff if target == "self" else _person("person", is_active=target != "inactive")
        before = _export(person, status, staff=_person("colleague")) if status else None
        client = _client(staff, proven=proven)

        described, asked = client.get(_of(person)), client.post(_of(person))

        assert described.status_code == (200 if may else 403)
        early = status not in (None, "failed")
        if may:
            assert (described.json()["latest"] or {}).get("id") == (str(before.pk) if before else None)
            assert (described.json()["next_at"] is not None) == early
        if not may:
            assert asked.status_code == 403
        elif target != "other":
            assert asked.status_code == 400
        elif early:
            assert asked.status_code == 409
        else:
            assert asked.status_code == (202 if proven else 403)
        if asked.status_code == 202:
            export = DataExport.objects.get(pk=asked.json()["id"])
            assert (export.user, export.asked_by) == (person, staff)
            assert client.get(_download(export)).status_code == 404
        transaction.set_rollback(True)


@pytest.mark.parametrize("reason", ["in_progress", "too_soon"])
@pytest.mark.parametrize("by_staff", [True, False])
def test_a_refusal_met_only_in_asking_is_said_alike(monkeypatch, reason, by_staff):
    at = timezone.now()

    def refused(*args, **kwargs):
        raise ExportRefused(reason, at)

    monkeypatch.setattr(asking, "request_export", refused)
    person = User(email="person@example.test")

    with pytest.raises(Exception) as answer:
        asking.ask(person, staff=person if by_staff else None)

    assert (answer.value.status_code, answer.value.detail["code"], answer.value.detail["retry_at"]) == (
        409,
        reason,
        at,
    )


def test_every_model_with_a_key_to_a_person_is_decided_on():
    assert export_problems() == []


SECRET = "S3CRET"
NAMES = st.text(st.characters(categories=["L", "N"]), min_size=1, max_size=12)


def _fill(person, other, name):
    """A row of each kind of theirs, and of somebody else's beside it, each with its secret."""
    now = timezone.now()
    later = now + timedelta(days=1)
    editors = Group.objects.create(name=name)
    for each in (person, other):
        each.groups.add(editors)
        each.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_MANAGE_USER))
        for kind in ("totp", "webauthn"):
            Authenticator.objects.create(user=each, type=kind, data={"name": name, "secret": SECRET})
        UserSession.objects.create(
            user=each, ip="192.0.2.1", user_agent=name, session_key=f"{SECRET}-{each.pk.hex[-20:]}", last_seen_at=now
        )
{%- if cookiecutter.social_login != "excluded" %}
        SocialAccount.objects.create(user=each, provider="google", uid=str(each.pk), extra_data={"token": SECRET})
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        make_token(user=each, scopes=each.user_permissions.all(), name=name)
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
    SupportSession.objects.create(user=person, impersonator=other, impersonator_label=other.email)
    theirs = UserSession.objects.create(
        user=person, ip="198.51.100.7", user_agent="support", session_key=SECRET, last_seen_at=now
    )
    SupportSession.objects.create(user=person, impersonator=other, impersonator_label=other.email, user_session=theirs)
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    application = get_application_model().objects.create(
        user=other, name=name, client_type="confidential", authorization_grant_type="authorization-code"
    )
    access = get_access_token_model().objects.create(
        user=person, application=application, token=SECRET, scope="read write", expires=later
    )
    get_refresh_token_model().objects.create(user=person, application=application, token=SECRET, access_token=access)
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    DirectInvitation.objects.create(email="invited@example.test", token_hash=SECRET, issued_by=person, expires_at=later)
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    Acceptance.objects.create(user=person, text=published(label="7").texts.get())
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
    import pghistory

    for uploader in (person, other):
        with pghistory.context(user=str(uploader.pk)):
            path = default_storage.save(f"attachments/{uploader.pk}.png", ContentFile(b"dot"))
            Attachment.objects.create(
                name=f"{uploader.pk}.png", storage="default", path=path, content_type="image/png", size=3
            )
{%- endif %}


@pytest.mark.django_db
@example(name="Ada")
@example(name="None")
@given(name=NAMES)
def test_a_copy_holds_theirs_and_neither_a_secret_nor_anybody_else(name):
    with transaction.atomic():
        person, other = _person("person", first_name=name), _person("other")
        _fill(person, other, name)
        export = DataExport.objects.create(user=person)

        built = build_export(export.pk)

        assert (built.status, built.error) == ("ready", "")
        with built.file.open("rb") as file, zipfile.ZipFile(file) as archive:
            topics = {
                each[: -len(".json")]: json.loads(archive.read(each))
                for each in archive.namelist()
                if each.endswith(".json")
            }
            held = [each for each in archive.namelist() if each.startswith("files/")]
            everything = b"\n".join(archive.read(each) for each in archive.namelist())
        (account,) = topics["users.user"]
        assert (account["email"], account["first_name"]) == (person.email, name)
        assert topics["users.usergroup"][0]["group"] == name
        assert topics["users.userpermission"][0]["permission"] == "users:manage:user"
        # A passkey has a name of its own; an authenticator app's data is only its secret.
        assert {row["type"]: row["name"] for row in topics["mfa.authenticator"]} == {"totp": None, "webauthn": name}
        assert [row["user_agent"] for row in topics["usersessions.usersession"]] == [name]
{%- if cookiecutter.impersonation != "excluded" %}
        assert [row["by"] for row in topics["impersonation.supportsession"]] == ["support", "support"]
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        assert [(row["name"], row["scopes"]) for row in topics["tokens.personalaccesstoken"]] == [
            (name, ["users:manage:user"])
        ]
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
        assert [(row["application"], row["scopes"]) for row in topics["oauth2_provider.accesstoken"]] == [
            (name, ["read", "write"])
        ]
        assert [row["application"] for row in topics["oauth2_provider.refreshtoken"]] == [name]
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
        assert [(row["role"], row["status"]) for row in topics["invitations.directinvitation"]] == [("sent", "pending")]
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
        assert [(row["document"], row["version"]) for row in topics["documents.acceptance"]] == [
            ("terms-of-service", "7")
        ]
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        assert [row["name"] for row in topics["attachments.attachment"]] == [f"{person.pk}.png"]
        assert [each.rsplit("/", 1)[-1] for each in held] == [f"{person.pk}.png"]
{%- else %}
        assert held == []
{%- endif %}
        assert person.session_epoch is None or str(person.session_epoch).encode() not in everything
        for absent in (SECRET, person.password, other.email, "invited@", "198.51.100.7"):
            assert absent.encode() not in everything
        transaction.set_rollback(True)


@pytest.mark.django_db
@example(by_staff=False, written=True)
@example(by_staff=False, written=False)
@example(by_staff=True, written=True)
@example(by_staff=True, written=False)
@given(by_staff=st.booleans(), written=st.booleans())
def test_what_the_person_is_told_and_never_of_a_failure_that_is_staffs(by_staff, written):
    def write(self, export, out):
        languages.append(translation.get_language())
        if not written:
            raise OSError("no room")

    languages = []
    with transaction.atomic(), pytest.MonkeyPatch.context() as patch:
        patch.setattr(Zip, "write", write)
        person, staff = _person("person"), _person("staff")

        export = build_export(request_export(person, asked_by=staff if by_staff else None).pk)

        told = list(Notice.objects.filter(kind__name="data_export").values_list("variant", "snapshot"))
        page = f"{settings.FRONTEND_ORIGIN}/profile/details#data-export"
        if written:
            until = export.expires_at.date().isoformat()
            told_of = {"user": str(person.pk), "by_staff": by_staff, "until": until, "page": page}
            assert told == [("ready", told_of)]
        else:
            assert told == ([] if by_staff else [("failed", {"user": str(person.pk), "page": page})])
        # Nobody chose a language here, so it is the deployment's own.
        assert languages == [settings.LANGUAGE_CODE]
        transaction.set_rollback(True)


@given(until=st.dates())
def test_the_inbox_says_until_when_or_to_ask_again(until):
    message = text_of("data_export").message

    assert rendered(message, {"until": until.isoformat()}, "ready").endswith(f"until {until.isoformat()}.")
    assert rendered(message, {}, "failed").startswith("A copy of your data couldn't be made. Ask for it again")
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
@pytest.mark.parametrize("staffs", [True, False])
def test_support_signed_in_as_somebody_reaches_none_of_it(staffs):
    from apps.users.impersonation import IMPERSONATOR_SESSION_KEY

    person, other = _person("person"), _person("other")
    person.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_EXPORT_USER))
    client = _client(person, proven=True)
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(other.pk)
    session.save()
    address = _of(other) if staffs else OWN

    for answer in (client.get(address), client.post(address)):
        assert (answer.status_code, answer.json()["code"]) == (403, "impersonating")
{%- endif %}
