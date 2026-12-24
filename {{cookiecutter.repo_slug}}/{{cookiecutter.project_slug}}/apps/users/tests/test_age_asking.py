"""Raising the age asks nobody who already has an account: staff see how many there are, and pick the day."""

from datetime import timedelta

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.utils import timezone

from apps.common.links import api_path
from apps.users.models.user import User
from apps.users.permissions import Permission


URL = api_path("users:age-asking-current")


@pytest.fixture
def staff(signed_in, headless):
    signed_in.is_staff = True
    signed_in.save()
    signed_in.user_permissions.add(PermissionRow.objects.get(codename=Permission.USERS_MANAGE_SITE_SETTINGS))
    headless.prove()
    return signed_in


@pytest.fixture
def bob(db):
    return User.objects.create_user(email="bob@example.test")


def _ask(client, headless, day):
    # A proof buys one act.
    headless.prove()
    return client.post(URL, {"day": day and day.isoformat()}, content_type="application/json")


@pytest.mark.django_db
def test_with_no_age_set_there_is_nobody_to_ask(client, headless, staff, bob, audited):
    nobody = {"minimum_age": 0, "people": 0, "day": None}

    assert client.get(URL).json() == nobody
    assert _ask(client, headless, timezone.localdate()).json() == nobody

    bob.refresh_from_db()
    assert bob.age_asked_from is None
    assert "age.asked_of_people" not in [line["event"] for line in audited]


@pytest.mark.django_db
def test_staff_ask_from_a_day_move_it_and_take_it_back(client, headless, staff, bob, settings, audited):
    settings.MINIMUM_AGE = 16
    made_without = User.objects.create_user(email="new@example.test")
    today = timezone.localdate()
    day = today + timedelta(days=30)

    # Bob and the one asked already: never staff.
    assert client.get(URL).json() == {"minimum_age": 16, "people": 2, "day": None}
    assert _ask(client, headless, day).json() == {"minimum_age": 16, "people": 2, "day": day.isoformat()}
    bob.refresh_from_db()
    made_without.refresh_from_db()
    assert (bob.age_asked_from, made_without.age_asked_from) == (day, today)

    later = day + timedelta(days=1)
    assert _ask(client, headless, later).json()["day"] == later.isoformat()
    assert _ask(client, headless, None).json() == {"minimum_age": 16, "people": 2, "day": None}
    made_without.refresh_from_db()
    assert made_without.age_asked_from == today

    said = [line for line in audited if line["event"] == "age.asked_of_people"]
    assert [(line["staff"], line["day"], line["people"]) for line in said] == [
        (str(staff.pk), day.isoformat(), 1),
        (str(staff.pk), later.isoformat(), 1),
        (str(staff.pk), None, 1),
    ]


@pytest.mark.django_db
def test_today_is_the_earliest_day(client, headless, staff, bob, settings):
    settings.MINIMUM_AGE = 16
    today = timezone.localdate()

    refused = _ask(client, headless, today - timedelta(days=1))

    assert refused.status_code == 400
    assert refused.json()["day"] == [{"message": "Pick today or a later day.", "code": "past"}]
    assert _ask(client, headless, today).status_code == 200


@pytest.mark.django_db
def test_other_staff_read_it_and_change_nothing(client, signed_in, headless, bob, settings):
    settings.MINIMUM_AGE = 16
    signed_in.is_staff = True
    signed_in.save()
    headless.prove()

    assert client.get(URL).status_code == 200
    assert _ask(client, headless, timezone.localdate()).status_code == 403
    bob.refresh_from_db()
    assert bob.age_asked_from is None
