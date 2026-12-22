"""Acting on several people or groups at once from the admin: every picked one is changed as acting on each would,
or, one refused, none is; whoever is already gone is left so."""

import time
import uuid

import pytest
from allauth.mfa.models import Authenticator
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.users.models.group import Group
from apps.users.models.user import User
from apps.users.permissions import Permission
from conftest import give_authentication_records


def _proved(client, person):
    # A proof is spent by each act it allows: every example proves afresh.
    session = client.session
    give_authentication_records(session, person, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()


@pytest.fixture
def manager(client, db):
    person = User.objects.create_user(email="manager@example.test", username="manager", is_staff=True)
    person.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER), str(Permission.USERS_DELETE_USER)]))
    client.force_login(person)
    return client, person


ACTS = {
    "reset": api_path("users:users-second-factor-reset-many"),
    "delete": api_path("users:users-account-delete-accounts"),
}
# Per person: a superuser, picked.
PEOPLE = st.lists(st.tuples(st.booleans(), st.booleans()), max_size=4)


# Each refusal on its own, pinned: yourself, a superuser, nobody; and only somebody already gone. Then each act done.
@example(act="reset", people=[(False, True)], picks_self=True, gone=False)
@example(act="delete", people=[(True, True), (False, True)], picks_self=False, gone=False)
@example(act="delete", people=[], picks_self=False, gone=False)
@example(act="reset", people=[], picks_self=False, gone=True)
@example(act="delete", people=[(False, True), (False, False)], picks_self=False, gone=True)
@example(act="reset", people=[(False, True), (False, False)], picks_self=False, gone=False)
@given(act=st.sampled_from(sorted(ACTS)), people=PEOPLE, picks_self=st.booleans(), gone=st.booleans())
def test_acting_on_picked_people_changes_exactly_them_or_nobody(manager, act, people, picks_self, gone):
    client, person = manager
    with transaction.atomic():
        made = [
            User.objects.create_user(email=f"p{at}@example.test", username=f"p{at}", is_superuser=su, is_staff=su)
            for at, (su, _picked) in enumerate(people)
        ]
        for each in made:
            Authenticator.objects.create(user=each, type=Authenticator.Type.TOTP, data={})
        picked = [each for each, (_su, chosen) in zip(made, people) if chosen]
        ids = [str(each.pk) for each in picked] + ([str(person.pk)] if picks_self else [])
        ids += [str(uuid.uuid4())] if gone else []
        _proved(client, person)

        response = client.post(ACTS[act], {"ids": ids}, content_type="application/json")

        def untouched(each):
            if act == "reset":
                return Authenticator.objects.filter(user=each).exists()
            return User.objects.filter(email=each.email).exists()

        if not ids or picks_self or any(each.is_superuser for each in picked):
            assert response.status_code == 400
            assert all(untouched(each) for each in made)
        else:
            assert response.status_code == 204
            assert [untouched(each) for each in made] == [each not in picked for each in made]
        transaction.set_rollback(True)


@example(groups=[True, False], gone=False)
@example(groups=[], gone=False)
@example(groups=[], gone=True)
@given(groups=st.lists(st.booleans(), max_size=4), gone=st.booleans())
def test_deleting_picked_groups_deletes_exactly_them(manager, groups, gone):
    client, person = manager
    with transaction.atomic():
        person.user_permissions.add(*rows_named([str(Permission.USERS_GRANT_RIGHTS)]))
        made = [Group.objects.create(name=f"g{at}") for at in range(len(groups))]
        picked = [each for each, chosen in zip(made, groups) if chosen]
        ids = [str(each.pk) for each in picked] + ([str(uuid.uuid4())] if gone else [])
        _proved(client, person)

        response = client.post(api_path("users:groups-destroy-many"), {"ids": ids}, content_type="application/json")

        left = set(Group.objects.filter(pk__in=[each.pk for each in made]).values_list("pk", flat=True))
        if not ids:
            assert response.status_code == 400
            assert left == {each.pk for each in made}
        else:
            assert response.status_code == 204
            assert left == {each.pk for each in made if each not in picked}
        transaction.set_rollback(True)
