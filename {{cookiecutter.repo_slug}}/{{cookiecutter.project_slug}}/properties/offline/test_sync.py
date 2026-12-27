"""Whatever a device sends, it changes its own person's name, language and unread items, and nothing else."""

import pytest
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.notifications.kinds import ACCOUNT_CHANGED
from apps.notifications.models import InboxItem
from apps.offline.models import SyncLogEntry
from apps.offline.tasks import prune_old_changes
from apps.offline.tests.conftest import Device
from apps.users.models.user import User
from apps.users.tests import conftest as users
from conftest import deliver_waiting_notices


alice = users.alice

pytestmark = pytest.mark.django_db

THEIRS_TO_CHANGE = {"username", "first_name", "last_name", "language", "updated_at"}
FIELDS = st.sampled_from(
    ["username", "first_name", "last_name", "language", "email", "password", "is_staff", "is_superuser", "is_active"]
    + ["id", "phone", "user_permissions", "groups", "labels", "read_at", "user", "payload", "kind"]
)
JSON = st.one_of(
    st.none(), st.booleans(), st.integers(-5, 5), st.text(max_size=20), st.just("2026-01-01T00:00:00Z"), st.just([])
)
ENTRY = st.fixed_dictionaries(
    {
        "model": st.sampled_from(["profile", "inbox", "users", "labels"]),
        "whose": st.sampled_from(["mine", "theirs"]),
        "method": st.sampled_from(["POST", "PUT", "PATCH", "DELETE"]),
        "body": st.dictionaries(FIELDS, JSON, max_size=5),
    }
)


def _state(model, **which):
    return {row["id"]: row for row in model.objects.filter(**which).values()}


@given(entries=st.lists(ENTRY, min_size=1, max_size=4))
@example(entries=[{"model": "profile", "whose": "mine", "method": "PATCH", "body": {"email": "x", "is_staff": True}}])
@example(
    entries=[{"model": "inbox", "whose": "theirs", "method": "PATCH", "body": {"read_at": "2026-01-01T00:00:00Z"}}]
)
@example(entries=[{"model": "inbox", "whose": "mine", "method": "PATCH", "body": {"read_at": "2026-01-01T00:00:00Z"}}])
def test_a_push_reaches_only_what_is_theirs_to_change(client, alice, entries):
    with transaction.atomic():
        client.force_login(alice)
        bob = User.objects.create_user(username="bob", email="bob@example.test", is_staff=True)
        for person in (alice, bob):
            raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(person.pk)})
        deliver_waiting_notices()
        rows = {
            (whose, model): InboxItem.objects.get(user=person).pk if model == "inbox" else person.pk
            for whose, person in (("mine", alice), ("theirs", bob))
            for model in ("profile", "inbox", "users", "labels")
        }
        people, items = _state(User), _state(InboxItem)

        response = Device(client).push(
            *(
                {
                    "model": entry["model"],
                    "id": str(rows[entry["whose"], entry["model"]]),
                    "method": entry["method"],
                    "body": entry["body"],
                    "if_match": "*",
                }
                for entry in entries
            )
        )

        assert response.status_code == 200, response.content
        assert all(result["status"] < 500 for result in response.json()["results"])
        after, items_after = _state(User), _state(InboxItem)
        assert after.keys() == people.keys() and items_after.keys() == items.keys()
        assert after[bob.pk] == people[bob.pk]
        changed = {name for name, value in after[alice.pk].items() if value != people[alice.pk][name]}
        assert changed <= THEIRS_TO_CHANGE
        for pk, item in items_after.items():
            moved = {name for name, value in item.items() if value != items[pk][name]}
            assert moved <= ({"read_at", "version"} if item["user_id"] == alice.pk else set())
        transaction.set_rollback(True)


@given(name=st.text(st.characters(codec="ascii", categories=["L"]), max_size=20))
def test_a_first_sync_holds_exactly_their_own_rows(client, alice, name):
    with transaction.atomic():
        client.force_login(alice)
        bob = User.objects.create_user(username="bob", email="bob@example.test", first_name=name)
        for person in (alice, bob):
            raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(person.pk)})
        deliver_waiting_notices()
        mine = InboxItem.objects.get(user=alice)

        page = Device(client).changes().json()

        held = {(change["model"], change["id"]) for change in page["changes"] if change["op"] == "upsert"}
        assert held == {("profile", str(alice.pk)), ("inbox", str(mine.pk))}
        transaction.set_rollback(True)


@given(names=st.lists(st.sampled_from(["Ada", "Bea"]), max_size=4))
def test_pruning_forgets_no_change_a_device_may_still_ask_for(alice, names):
    with transaction.atomic():
        for name in names:
            User.objects.filter(pk=alice.pk).update(first_name=name)
        logged = SyncLogEntry.objects.count()
        assert logged > 0
        assert prune_old_changes() is NOTHING_DONE
        assert SyncLogEntry.objects.count() == logged
        transaction.set_rollback(True)


def test_a_device_makes_no_inbox_item(client, alice):
    client.force_login(alice)
    made = Device(client).push({"model": "inbox", "id": str(alice.pk), "method": "POST", "body": {}})
    assert made.json()["results"][0]["status"] == 405
