"""A device holds its own person's inbox and profile, and changes only what the API lets them change."""

import datetime

import pytest
from django.utils import timezone
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.sync.checks import sync_problems
from isik.django.apps.sync.declarations import synced_models
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.links import api_path
from apps.common.openapi import api_document
from apps.notifications.kinds import ACCOUNT_CHANGED
from apps.notifications.models import InboxItem
from apps.offline.models import SyncLogEntry
from apps.offline.tasks import prune_old_changes
from apps.offline.tests.conftest import PROTOCOL, rows
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models import SiteSettings
from apps.users.models.user import User
from apps.users.names import NameRequirement
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.users.personal_access_tokens import make_token
{%- endif %}
from conftest import deliver_waiting_notices, versioned


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.test", first_name="Bob")


def item_of(user):
    raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(user.pk)})
    deliver_waiting_notices()
    return InboxItem.objects.get(user=user)


@pytest.mark.django_db
def test_a_first_sync_brings_their_own_rows_and_nobody_elses(device, signed_in, bob):
    mine, _ = item_of(signed_in), item_of(bob)

    page = device.changes().json()

    assert list(rows(page, "inbox")) == [str(mine.pk)]
    assert list(rows(page, "profile")) == [str(signed_in.pk)]
    assert set(rows(page, "profile")[str(signed_in.pk)]["data"]) == {
        "id",
        "username",
        "email",
        "first_name",
        "last_name",
        "language",
        "created_at",
        "updated_at",
    }


@pytest.mark.django_db
def test_staff_who_see_every_account_still_hold_only_their_own(device, signed_in, bob):
    User.objects.filter(pk=signed_in.pk).update(is_staff=True, is_superuser=True)
    theirs = item_of(bob)

    page = device.changes().json()
    refused = [
        device.sends(model="profile", id=str(bob.pk), body={"first_name": "Rob"}, if_match="*"),
        device.sends(model="inbox", id=str(theirs.pk), body={"read_at": timezone.now().isoformat()}),
    ]

    assert str(bob.pk) not in str(page) and str(theirs.pk) not in str(page)
    assert [result["status"] for result in refused] == [404, 404]
    bob.refresh_from_db()
    theirs.refresh_from_db()
    assert (bob.first_name, theirs.read_at) == ("Bob", None)


@pytest.mark.django_db(transaction=True)
def test_after_the_first_sync_only_what_changed_comes(device, signed_in):
    item = item_of(signed_in)
    cursor = device.changes().json()["cursor"]

    InboxItem.objects.filter(pk=item.pk).update(read_at=timezone.now())
    page = device.changes(cursor).json()

    assert [change["id"] for change in page["changes"]] == [str(item.pk)]
    assert page["changes"][0]["data"]["read_at"] is not None


@pytest.mark.django_db
def test_a_change_made_offline_lands_and_says_its_new_version(device, signed_in, settings):
    settings.NAME_REQUIREMENT = NameRequirement.USERNAME_WITH_OPTIONAL_FULL
    version = versioned(signed_in)["If-Match"]

    result = device.sends(model="profile", id=str(signed_in.pk), body={"first_name": "Ally"}, if_match=version)

    signed_in.refresh_from_db()
    assert (result["status"], result["data"]["first_name"], signed_in.first_name) == (200, "Ally", "Ally")
    assert result["etag"] == versioned(signed_in)["If-Match"] != version


@pytest.mark.django_db
def test_a_change_to_a_row_changed_meanwhile_is_refused_with_the_row_as_it_is(device, signed_in):
    old = versioned(signed_in)["If-Match"]
    User.objects.filter(pk=signed_in.pk).update(first_name="Alicia")

    result = device.sends(model="profile", id=str(signed_in.pk), body={"first_name": "Ally"}, if_match=old)

    signed_in.refresh_from_db()
    assert (result["status"], result["current"]["first_name"], signed_in.first_name) == (412, "Alicia", "Alicia")
    assert result["etag"] == versioned(signed_in)["If-Match"]


@pytest.mark.django_db
def test_a_change_naming_no_version_is_refused(device, signed_in):
    assert device.sends(model="profile", id=str(signed_in.pk), body={"first_name": "Ally"})["status"] == 428


@pytest.mark.django_db
def test_what_needs_internet_is_not_changed_by_a_push(device, signed_in):
    before = User.objects.values().get(pk=signed_in.pk)
    asked = {
        "email": "other@example.test",
        "password": "a-new-password",
        "is_staff": True,
        "is_superuser": True,
        "is_active": False,
        "user_permissions": [1],
        "labels": ["vip"],
    }

    device.sends(model="profile", id=str(signed_in.pk), body=asked, if_match=versioned(signed_in)["If-Match"])

    after = User.objects.values().get(pk=signed_in.pk)
    assert {name for name in before if before[name] != after[name]} <= {"updated_at"}
    assert not signed_in.user_permissions.exists() and not signed_in.labels.exists()


@pytest.mark.django_db
@pytest.mark.parametrize("method", ["POST", "PUT", "DELETE"])
@pytest.mark.parametrize("model", ["inbox", "profile"])
def test_nothing_is_made_or_deleted_from_a_device(device, signed_in, model, method):
    row = signed_in if model == "profile" else item_of(signed_in)
    held = User.objects.count(), InboxItem.objects.count()

    result = device.sends(model=model, id=str(row.pk), body={}, if_match="*", method=method)

    # Refused for good: a 5xx is one a device would send again for ever.
    assert result["status"] == 405
    assert result["errors"] == {"code": "sync_action_not_allowed"}
    assert (User.objects.count(), InboxItem.objects.count()) == held


@pytest.mark.django_db
def test_a_model_that_is_not_synced_is_refused(device, signed_in):
    assert device.sends(model="labels", id="1", body={})["errors"] == {"code": "sync_model_unknown"}


@pytest.mark.django_db
def test_an_item_read_offline_keeps_when_it_was_read(device, signed_in):
    item = item_of(signed_in)
    InboxItem.objects.filter(pk=item.pk).update(created_at=timezone.now() - datetime.timedelta(days=3))
    raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(signed_in.pk)})
    deliver_waiting_notices()
    read_at = timezone.now() - datetime.timedelta(days=1)

    result = device.sends(model="inbox", id=str(item.pk), body={"read_at": read_at.isoformat()}, if_match='"1"')

    item.refresh_from_db()
    assert (result["status"], item.read_at) == (200, read_at)
    assert result["data"]["id"] == str(item.pk)
    assert InboxItem.objects.exclude(pk=item.pk).get().read_at is None


@pytest.mark.django_db
def test_a_second_device_reading_it_changes_nothing_and_is_no_conflict(device, signed_in):
    item = item_of(signed_in)
    device.sends(model="inbox", id=str(item.pk), body={"read_at": timezone.now().isoformat()}, if_match='"1"')
    first = InboxItem.objects.get(pk=item.pk).read_at

    result = device.sends(model="inbox", id=str(item.pk), body={"read_at": "2100-01-01T00:00:00Z"}, if_match='"1"')

    assert (result["status"], InboxItem.objects.get(pk=item.pk).read_at) == (200, first)


@pytest.mark.django_db
def test_a_wrong_clock_reads_it_no_earlier_than_it_came_and_no_later_than_now(device, signed_in):
    item = item_of(signed_in)

    device.sends(model="inbox", id=str(item.pk), body={"read_at": "1999-01-01T00:00:00Z"})
    assert InboxItem.objects.get(pk=item.pk).read_at == item.created_at

    InboxItem.objects.filter(pk=item.pk).update(read_at=None)
    device.sends(model="inbox", id=str(item.pk), body={"read_at": "2100-01-01T00:00:00Z"})
    assert item.created_at < InboxItem.objects.get(pk=item.pk).read_at <= timezone.now()


@pytest.mark.django_db
def test_an_item_is_never_marked_unread(device, signed_in):
    item = item_of(signed_in)

    result = device.sends(model="inbox", id=str(item.pk), body={"read_at": None})

    assert (result["status"], list(result["errors"])) == (400, ["read_at"])


# In a transaction of its own: a refusal rolls back the test's, which a push is served outside of.
@pytest.mark.django_db(transaction=True)
def test_switched_off_a_device_gets_and_sends_nothing(client, device, signed_in, offline_off):
    pushed = device.push({"model": "profile", "id": str(signed_in.pk), "body": {"first_name": "Ally"}})

    assert (device.changes().status_code, pushed.status_code) == (403, 403)
    assert "Working offline is switched off here." in device.changes().content.decode()
    assert client.get(api_path("users:users-me")).json()["offline_days"] is None


@pytest.mark.django_db(transaction=True)
def test_under_site_staff_switch_it_and_set_the_days(client, device, signed_in, settings):
    settings.OFFLINE = "site"
    assert device.changes().status_code == 403

    SiteSettings.objects.create(offline=True, offline_days=12)

    assert device.changes().status_code == 200
    assert client.get(api_path("users:users-me")).json()["offline_days"] == 12


@pytest.mark.django_db
def test_nobody_signed_in_is_a_401_which_pauses_a_device(device):
    assert device.changes().status_code == 401
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
def test_support_signed_in_as_somebody_takes_no_copy(client, device, signed_in, bob):
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(bob.pk)
    session.save()

    assert device.changes().status_code == 403
{%- endif %}

{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_a_token_takes_no_copy(client, alice):
    headers = {**PROTOCOL, "Authorization": f"Bearer {make_token(user=alice, scopes=[], name='CI').issued_token}"}

    assert client.get(api_path("offline:sync-changes"), headers=headers).status_code == 403
{%- endif %}


@pytest.mark.django_db
def test_a_push_holds_a_hundred_changes_at_most(client, device, signed_in):
    entry = {"model": "labels", "id": "1", "body": {}}

    assert client.get(api_path("offline:sync-capabilities"), headers=PROTOCOL).json()["push"] == {
        "backend": "isik.django.apps.sync.push.ViewPushBackend",
        "max_entries": 100,
        "max_bytes": 1_000_000,
    }
    assert device.push(*[entry] * 100).status_code == 200
    assert device.push(*[entry] * 101).status_code == 413


@pytest.mark.django_db(transaction=True)
def test_old_changes_are_pruned_and_a_device_from_before_starts_afresh(device, signed_in, settings):
    cursor = device.changes().json()["cursor"]
    User.objects.filter(pk=signed_in.pk).update(first_name="Ally")
    assert prune_old_changes() is NOTHING_DONE

    django = settings.ISIK["DJANGO"]
    settings.ISIK = {
        **settings.ISIK,
        "DJANGO": {**django, "SYNC": {**django["SYNC"], "RETENTION": datetime.timedelta(0)}},
    }

    assert prune_old_changes() > 0
    assert SyncLogEntry.objects.exclude(op="pruned").count() == 0
    assert device.changes(cursor).status_code == 410


def test_the_schema_tells_a_client_each_table_it_keeps():
    schemas = api_document()["components"]["schemas"]
    described = {schema["x-sync"]["model"]: schema["x-sync"] for schema in schemas.values() if "x-sync" in schema}

    assert set(described) == set(synced_models()) == {"inbox", "profile"}
    assert (described["inbox"]["path"], described["profile"]["path"]) == ("/v0/notifications/inbox/", "/v0/profiles/")
    assert described["inbox"]["scope"] == {"kind": "user", "field": "user"}
    assert described["inbox"]["columns"]["read_at"] == "datetime"
    assert described["inbox"]["indexed"] == [["created_at"]]


def test_every_synced_model_can_be_synced():
    assert sync_problems() == []
