from datetime import UTC, date, datetime

import pgtrigger
import pytest
from allauth.account.models import EmailAddress
from allauth.mfa.models import Authenticator

from apps.common.links import api_path
from apps.users.models.group import Group
from apps.users.models.user import User
from apps.users.people_filters import _having


PEOPLE = api_path("users:users-list")


def _person(name, **fields):
    return User.objects.create_user(username=name, email=f"{name}@example.test", **fields)


@pytest.fixture
def found(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()

    def names(**asked):
        answer = client.get(PEOPLE, {"search": "@example.test", **asked})
        assert answer.status_code == 200, answer.json()
        listed = [row["username"] for row in answer.json()["results"]]
        return [name for name in listed if name in {"ada", "bea", "cem"}]

    return names


@pytest.mark.django_db
def test_people_are_found_by_any_or_all_of_their_groups(found):
    writers, editors = Group.objects.create(name="Writers"), Group.objects.create(name="Editors")
    _person("ada").groups.add(writers, editors)
    _person("bea").groups.add(writers)
    _person("cem")
    both = [str(writers.pk), str(editors.pk)]
    assert found(groups=both) == ["ada", "bea"]
    assert found(groups=both, groups_match="all") == ["ada"]


@pytest.mark.django_db
def test_people_are_found_by_the_language_they_chose(found):
    _person("ada", language="en")
    _person("bea")
    assert found(language="en") == ["ada"]


@pytest.mark.django_db
def test_recovery_codes_alone_are_no_second_factor(found):
    Authenticator.objects.create(user=_person("ada"), type=Authenticator.Type.TOTP, data={})
    Authenticator.objects.create(user=_person("bea"), type=Authenticator.Type.RECOVERY_CODES, data={})
    assert found(second_factor="true") == ["ada"]
    assert found(second_factor="false") == ["bea"]


@pytest.mark.django_db
def test_a_yes_or_no_filter_finds_those_with_rows_or_those_without():
    """Called here: the filters were made at import, before any test could change what makes them."""
    ada, bea = _person("ada"), _person("bea")
    Authenticator.objects.create(user=ada, type=Authenticator.Type.TOTP, data={})
    people = User.objects.filter(pk__in=[ada.pk, bea.pk])
    narrow = _having(Authenticator.objects.all)
    assert list(narrow(people, "has_one", True)) == [ada]
    assert list(narrow(people, "has_one", False)) == [bea]


@pytest.mark.django_db
def test_only_a_confirmed_primary_address_counts(found):
    for name, primary, verified in (("ada", True, True), ("bea", True, False), ("cem", False, True)):
        EmailAddress.objects.create(user=_person(name), email=f"{name}@mail.test", primary=primary, verified=verified)
    assert found(email_confirmed="true") == ["ada"]
    assert found(email_confirmed="false") == ["bea", "cem"]


@pytest.mark.django_db
def test_both_ends_of_a_range_of_days_are_in_it(found):
    for name, day in (("ada", 1), ("bea", 2), ("cem", 3)):
        pk = _person(name).pk
        made = datetime(2026, 5, day, 12, tzinfo=UTC)
        with pgtrigger.ignore():
            User.objects.filter(pk=pk).update(created_at=made, last_used_on=date(2026, 6, day))
    assert found(joined_from="2026-05-02") == ["bea", "cem"]
    assert found(joined_until="2026-05-02") == ["ada", "bea"]
    assert found(used_from="2026-06-02") == ["bea", "cem"]
    assert found(used_until="2026-06-02") == ["ada", "bea"]
