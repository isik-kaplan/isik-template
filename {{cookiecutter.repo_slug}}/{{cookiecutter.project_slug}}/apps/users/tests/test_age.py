"""A birth date judged: which day it is where they are, the birthday itself, and what an account shows years later."""

from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace

import pytest
from django.core.management import call_command
from django.db.models.signals import pre_save

from apps.users import age
from apps.users.age import (
    NOTHING_ASKED,
    AgeRequirement,
    existing_people,
    refusal,
    requirement,
    their_today,
    unanswered,
    without_an_answer,
    years_between,
)
from apps.users.models.user import User


TODAY = date(2027, 3, 1)
WHY = {
    None: None,
    "required": ("Enter your date of birth.", "required"),
    "not_a_birth_date": (
        "That isn't a date of birth. Check the day, the month and the year.",
        "not_a_birth_date",
    ),
    "too_young": ("You are not old enough for an account here.", "too_young"),
}


@pytest.fixture
def clock(monkeypatch):
    """Noon UTC on 1 March 2027, or the moment given."""

    def at(moment=datetime(2027, 3, 1, 12, tzinfo=UTC)):
        monkeypatch.setattr(age, "timezone", SimpleNamespace(now=lambda: moment, localdate=lambda: moment.date()))

    at()
    return at


def _why(birth_date, limit=13, time_zone="UTC"):
    refused = refusal(birth_date, limit, time_zone)
    return None if refused is None else (str(refused[0]), refused[1])


@pytest.mark.parametrize(
    ("birth_date", "code"),
    [
        ("2014-03-01", None),
        ("2014-03-02", "too_young"),
        ("2014-02-28", None),
        ("2027-03-01", "too_young"),
        ("2027-03-02", "not_a_birth_date"),
        ("1906-03-02", None),
        ("1906-03-01", "not_a_birth_date"),
        ("2014-02-30", "not_a_birth_date"),
        ("01/03/2000", "not_a_birth_date"),
        ("", "required"),
        (None, "required"),
    ],
)
def test_a_birth_date_is_judged_on_the_day_itself(clock, birth_date, code):
    assert _why(birth_date) == WHY[code]


@pytest.mark.parametrize(
    ("end", "years"),
    [(date(2025, 2, 28), 12), (date(2025, 3, 1), 13), (date(2028, 2, 28), 15), (date(2028, 2, 29), 16)],
)
def test_somebody_born_on_29_february_is_older_on_1_march_in_other_years(end, years):
    assert years_between(date(2012, 2, 29), end) == years


@pytest.mark.parametrize(
    ("time_zone", "code"),
    [
        ("Pacific/Kiritimati", None),
        ("Europe/Istanbul", "too_young"),
        ("America/Los_Angeles", "too_young"),
        # Nothing readable: the day has to have come everywhere.
        (None, "too_young"),
        ("", "too_young"),
        ("Nowhere/Land", "too_young"),
        ("/etc/passwd", "too_young"),
        ("America", "too_young"),
    ],
)
def test_a_birthday_comes_when_it_comes_where_they_are(clock, time_zone, code):
    # Already the 2nd in Kiritimati, 14 hours ahead.
    assert _why("2014-03-02", time_zone=time_zone) == WHY[code]


def test_with_no_time_zone_the_day_ends_last_of_all(clock):
    clock(datetime(2027, 3, 2, 11, 59, tzinfo=UTC))
    assert their_today(None) == date(2027, 3, 1)
    clock(datetime(2027, 3, 2, 12, tzinfo=UTC))
    assert their_today(None) == date(2027, 3, 2)


def _made(email="bob@example.test", **fields):
    person = User.objects.create_user(email=email)
    User.objects.filter(pk=person.pk).update(**fields)
    person.refresh_from_db()
    return person


@pytest.mark.django_db
def test_an_account_made_with_an_age_set_and_no_answer_waits_at_once(settings, clock):
    settings.MINIMUM_AGE = 13

    person = User.objects.create_user(email="bob@example.test")

    assert person.age_asked_from == TODAY
    assert requirement(person) == AgeRequirement(required=True, required_from=None)
    assert unanswered(person) is True
    # Saving it again moves nothing.
    clock(datetime(2027, 3, 5, tzinfo=UTC))
    person.save()
    assert person.age_asked_from == TODAY


@pytest.mark.django_db
def test_with_no_age_set_nobody_is_asked(settings):
    person = User.objects.create_user(email="bob@example.test")
    assert person.age_asked_from is None

    User.objects.filter(pk=person.pk).update(age_asked_from=TODAY)
    person.refresh_from_db()

    assert requirement(person) == NOTHING_ASKED == AgeRequirement(required=False, required_from=None)
    assert unanswered(person) is False


@pytest.mark.django_db
def test_an_account_from_before_the_age_is_not_asked(settings):
    person = User.objects.create_user(email="bob@example.test")
    settings.MINIMUM_AGE = 13

    assert requirement(person) == NOTHING_ASKED


@pytest.mark.django_db
def test_a_fixture_is_loaded_as_it_was_written(settings):
    settings.MINIMUM_AGE = 13
    person = User(email="bob@example.test")

    pre_save.send(sender=User, instance=person, raw=True)
    assert person.age_asked_from is None
    pre_save.send(sender=User, instance=person)
    assert person.age_asked_from is not None


@pytest.mark.django_db
def test_until_the_day_staff_chose_the_question_is_only_announced(settings, clock):
    settings.MINIMUM_AGE = 13
    person = _made(age_asked_from=TODAY + timedelta(days=1))

    assert requirement(person) == AgeRequirement(required=True, required_from=date(2027, 3, 2))
    assert unanswered(person) is False
    assert requirement(person, today=date(2027, 3, 2)) == AgeRequirement(required=True, required_from=None)


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("against", "checked_on", "owes"),
    [
        (16, date(2027, 3, 1), False),
        (15, date(2027, 3, 1), True),
        (15, date(2026, 3, 1), False),
        (15, date(2026, 3, 2), True),
        (13, date(2024, 3, 1), False),
        (13, date(2024, 3, 2), True),
        (18, date(2027, 3, 1), False),
        (None, None, True),
    ],
)
def test_the_years_since_an_answer_count_towards_a_higher_age(settings, clock, against, checked_on, owes):
    settings.MINIMUM_AGE = 16
    person = _made(age_checked_against=against, age_checked_on=checked_on, age_asked_from=TODAY)

    assert requirement(person).required is owes
    assert list(without_an_answer(16, TODAY)) == ([person] if owes else [])


@pytest.mark.django_db
def test_on_29_february_the_years_before_count_from_the_28th():
    leap = date(2028, 2, 29)
    on_time = _made("a@example.test", age_checked_against=13, age_checked_on=date(2027, 2, 28))
    late = _made("b@example.test", age_checked_against=13, age_checked_on=date(2027, 3, 1))
    exact = _made("c@example.test", age_checked_against=10, age_checked_on=date(2024, 2, 29))

    assert (on_time in without_an_answer(14, leap), late in without_an_answer(14, leap)) == (False, True)
    assert exact not in without_an_answer(14, leap)


@pytest.mark.django_db
def test_staff_may_ask_whoever_has_an_account_but_never_let_off_one_made_without_an_answer(settings):
    before = _made("before@example.test")
    already_asked = _made("asked@example.test")
    User.objects.filter(pk=already_asked.pk).update(age_asked_from=already_asked.created_at.date() + timedelta(days=1))
    _made("off@example.test", is_active=False)
    settings.MINIMUM_AGE = 13
    made_without = User.objects.create_user(email="new@example.test")
    today = made_without.age_asked_from

    assert set(existing_people(13, today)) == {before, already_asked}
    assert set(without_an_answer(13, today)) == {before, already_asked, made_without}


@pytest.mark.django_db
def test_what_the_age_keeps_moves_neither_the_version_nor_the_history():
    person = _made()
    event = User.pgh_event_model if hasattr(User, "pgh_event_model") else next(iter(User.pgh_event_models.values()))
    events, updated_at = event.objects.count(), person.updated_at

    User.objects.filter(pk=person.pk).update(age_checked_on=TODAY, age_checked_against=13, age_asked_from=TODAY)

    person.refresh_from_db()
    assert (event.objects.count(), person.updated_at) == (events, updated_at)
    assert not {"age_checked_on", "age_checked_against", "age_asked_from"} & {f.name for f in event._meta.fields}


@pytest.mark.django_db
def test_the_superuser_made_at_setup_is_never_asked(settings):
    settings.MINIMUM_AGE = 18
    fields = {"phone": "+14155550199"} if "phone" in User.REQUIRED_FIELDS else {}

    call_command("createsuperuser", email="root@example.test", interactive=False, **fields)

    root = User.objects.get(email="root@example.test")
    assert root.age_asked_from is None
    assert unanswered(root) is False


@pytest.mark.django_db
@pytest.mark.parametrize("flag", ["is_staff", "is_superuser"])
def test_staff_are_neither_marked_nor_asked_nor_counted_whichever_flag_makes_them_so(settings, flag):
    settings.MINIMUM_AGE = 13
    made_so = User.objects.create_user(email="made@example.test", **{flag: True})
    assert made_so.age_asked_from is None

    # Owing an answer from before they were staff.
    owing = User.objects.create_user(email="owing@example.test")
    today = owing.age_asked_from
    assert requirement(owing).required is True
    setattr(owing, flag, True)
    owing.save()
    owing.refresh_from_db()

    assert requirement(owing) == NOTHING_ASKED
    assert not without_an_answer(13, today).exists()
    assert not existing_people(13, today).exists()

    # Not staff anymore, each is as they were: one owes it again, the other waits for staff to ask.
    User.objects.update(is_staff=False, is_superuser=False)
    owing.refresh_from_db()
    made_so.refresh_from_db()
    assert unanswered(owing) is True
    assert requirement(made_so) == NOTHING_ASKED
    assert list(existing_people(13, today)) == [made_so]
