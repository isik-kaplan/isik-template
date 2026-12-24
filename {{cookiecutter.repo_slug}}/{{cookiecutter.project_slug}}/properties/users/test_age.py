"""Whatever the birth date, the age and the way in: old enough makes an account that keeps no birth date, too young
leaves nothing, and an account made some other way opens only once its person answers."""

import datetime
from importlib import import_module
from types import SimpleNamespace

import pgtrigger
import pytest
from allauth.account.models import EmailAddress
from allauth.usersessions.models import UserSession
from django.conf import settings
from django.core import mail
from django.core.cache import cache
from django.db import transaction
from django.db.models.signals import pre_save
from django.test import Client, override_settings
from django.utils import timezone
from hypothesis import assume, example, given
from hypothesis import strategies as st
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
from rest_framework.exceptions import PermissionDenied
{%- endif %}

from apps.common.links import api_path{% if cookiecutter.social_login != "excluded" %}, auth_path{% endif %}
from apps.users.account_deletion import delete_by_staff
from apps.users.age import refusal, requirement, their_today, unanswered, without_an_answer, years_between
from apps.users.age_gate import let_through
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}
from apps.users.models.user import User
from apps.users.tests.conftest import PASSWORD, Headless, {% if cookiecutter.social_login != "excluded" %}back_from_a_provider, {% endif %}signup_names
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
from apps.users.token_pause import refuse_a_paused_token
{%- endif %}


ANSWER, STORE = api_path("users:users-age-answer"), api_path("users:users-age-store")
ASKING = api_path("users:age-asking-current")
SETTINGS = api_path("features:settings-list")
ADDRESS = "person@example.test"
ages = st.integers(1, 25)
days = st.dates(datetime.date(1995, 1, 1), datetime.date(2035, 12, 31))


def _rolled_back(run):
    with transaction.atomic():
        run()
        transaction.set_rollback(True)


def _born(years, extra=0):
    """The birth date of somebody that many years old today, and that many days more. Never 29 February."""
    today = their_today("UTC")
    day = today.replace(year=today.year - years, day=min(today.day, 28))
    return (day - datetime.timedelta(days=extra)).isoformat()


def _verified(person):
    EmailAddress.objects.create(user=person, email=person.email, verified=True, primary=True)


def _signup(**given):
    return {
        "email": ADDRESS,
        "password": PASSWORD,
{%- if cookiecutter.phone == "required" %}
        "phone": "+14155550123",
{%- endif %}
        **signup_names("person"),
        **given,
    }


@given(born=days, today=days)
@example(datetime.date(2012, 2, 29), datetime.date(2025, 2, 28))
@example(datetime.date(2012, 2, 29), datetime.date(2025, 3, 1))
def test_somebody_is_a_year_older_on_each_birthday_and_on_no_other_day(born, today):
    assume(today >= born)
    before = years_between(born, today - datetime.timedelta(days=1))
    birthday = (today.month, today.day) == (born.month, born.day)
    leapless = (born.month, born.day) == (2, 29) and (today.month, today.day) == (3, 1)
    leapless = leapless and (today - datetime.timedelta(days=1)).day == 28
    assert years_between(born, today) - before == (1 if birthday or leapless else 0)


@given(limit=ages, birth_date=st.one_of(st.none(), st.text(max_size=12), days.map(datetime.date.isoformat)))
@example(13, None)
@example(13, "")
@example(13, "2012-02-30")
@example(13, "1700-01-01")
@example(13, "9999-01-01")
@example(13, _born(13))
@example(13, _born(12))
def test_a_birth_date_lets_in_exactly_who_is_old_enough(limit, birth_date):
    refused = refusal(birth_date, limit, "UTC")
    code = None if refused is None else refused[1]
    if not birth_date:
        assert code == "required"
        return
    try:
        born = datetime.date.fromisoformat(birth_date)
    except ValueError:
        assert code == "not_a_birth_date"
        return
    today = their_today("UTC")
    if born > today or years_between(born, today) > 120:
        assert code == "not_a_birth_date"
    else:
        assert code == ("too_young" if years_between(born, today) < limit else None)


@given(time_zone=st.one_of(st.none(), st.text(max_size=8), st.sampled_from(["Asia/Tokyo", "Pacific/Kiritimati"])))
@example("America")
@example("/etc")
@example("Pacific/Kiritimati")
def test_whatever_is_given_for_a_time_zone_the_day_is_one_that_is_somewhere(time_zone):
    now = timezone.now()
    earliest, latest = now - datetime.timedelta(hours=12), now + datetime.timedelta(hours=14)
    assert earliest.date() <= their_today(time_zone) <= latest.date()


@pytest.mark.django_db
@given(
    limit=ages,
    against=ages,
    checked_on=st.one_of(st.none(), days),
    asked_from=st.one_of(st.none(), days),
    today=days,
)
@example(16, 13, None, datetime.date(2027, 3, 1), datetime.date(2027, 3, 1))
@example(16, 13, datetime.date(2024, 3, 1), datetime.date(2027, 3, 1), datetime.date(2027, 3, 1))
@example(16, 13, datetime.date(2024, 3, 2), datetime.date(2027, 3, 2), datetime.date(2027, 3, 1))
@example(14, 13, datetime.date(2027, 2, 28), None, datetime.date(2028, 2, 29))
def test_staff_and_the_gate_agree_on_who_has_shown_their_age(limit, against, checked_on, asked_from, today):
    # Nobody was checked on a day still to come.
    checked_on = checked_on and min(checked_on, today)

    def run():
        person = User.objects.create_user(email=ADDRESS)
        given_ = {} if checked_on is None else {"age_checked_on": checked_on, "age_checked_against": against}
        User.objects.filter(pk=person.pk).update(age_asked_from=asked_from, **given_)
        person.refresh_from_db()
        shown = checked_on is not None and against + years_between(checked_on, today) >= limit

        assert without_an_answer(limit, today).filter(pk=person.pk).exists() is not shown
        found = requirement(person, today)
        assert found.required is (asked_from is not None and not shown)
        assert found.required_from == (asked_from if found.required and asked_from > today else None)

    with override_settings(MINIMUM_AGE=limit):
        _rolled_back(run)


@pytest.mark.django_db
@given(limit=st.sampled_from([0, 13]), raw=st.booleans())
@example(13, False)
@example(13, True)
@example(0, False)
def test_an_account_made_any_other_way_waits_for_an_answer(limit, raw):
    def run():
        person = User(email=ADDRESS)
        pre_save.send(sender=User, instance=person, raw=raw)
        assert unanswered(person) is (limit == 13 and not raw)
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
        # Their tokens wait with them.
        if not unanswered(person):
            refuse_a_paused_token(person)
            return
        with pytest.raises(PermissionDenied) as refused:
            refuse_a_paused_token(person)
        assert refused.value.get_codes() == "age_required"
{%- endif %}

    with override_settings(MINIMUM_AGE=limit):
        _rolled_back(run)


WAYS = ["signup"{% if cookiecutter.social_login != "excluded" %}, "provider", "app"{% endif %}]


def _way_in(way):
    """How `way` posts a signup, its provider's part waiting already."""
    client = Client()
{%- if cookiecutter.social_login == "excluded" %}
    return lambda data: Headless(client).call("POST", "account:signup", data)
{%- else %}
    if way == "signup":
        return lambda data: Headless(client).call("POST", "account:signup", data)
    session = client.session if way == "provider" else import_module(settings.SESSION_ENGINE).SessionStore()
    back_from_a_provider(session, ADDRESS)
    if way == "provider":
        return lambda data: Headless(client).call("POST", "socialaccount:provider_signup", data)
    return lambda data: client.post(
        auth_path("headless:app:socialaccount:provider_signup"),
        data,
        content_type="application/json",
        HTTP_HOST=f"auth.{settings.PARENT_HOST}",
        HTTP_X_SESSION_TOKEN=session.session_key,
    )
{%- endif %}


@pytest.fixture
def ways(request):
{%- if cookiecutter.social_login != "excluded" %}
    from apps.users.tests import conftest

    # The providers fixture itself, by its function: this suite has none of its own.
    conftest.providers.__wrapped__(request.getfixturevalue("settings"), request.getfixturevalue("monkeypatch"))
{%- endif %}
    return WAYS


@pytest.mark.django_db
@pytest.mark.parametrize("way", WAYS)
@given(limit=ages, years=st.integers(0, 60), extra=st.integers(0, 300), answers=st.booleans())
@example(13, 13, 0, True)
@example(13, 12, 0, True)
@example(13, 30, 0, False)
def test_no_way_in_makes_an_account_too_young_or_without_an_answer(ways, way, limit, years, extra, answers):
    def run():
        cache.clear()
        mail.outbox.clear()
        birth_date = {"birth_date": _born(years, extra), "time_zone": "UTC"} if answers else {}
        response = _way_in(way)(_signup(**birth_date))

        person = User.objects.filter(email=ADDRESS).first()
        if answers and years >= limit:
            assert (person.age_checked_on, person.age_checked_against) == (timezone.localdate(), limit)
            assert not unanswered(person)
            return
        assert response.status_code == 400
        assert [error["code"] for error in response.json()["errors"]] == ["too_young" if answers else "required"]
        assert person is None
        assert mail.outbox == []

    with override_settings(MINIMUM_AGE=limit):
        _rolled_back(run)


@pytest.mark.django_db
@given(years=st.integers(0, 40))
@example(5)
@example(20)
def test_a_name_left_out_is_said_beside_what_the_birth_date_says(years):
    def run():
        cache.clear()
        with override_settings(NAME_REQUIREMENT="username_only"):
            response = _way_in("signup")({**_signup(birth_date=_born(years), time_zone="UTC"), "username": ""})
        params = {error["param"] for error in response.json()["errors"]}
        assert params == ({"username", "birth_date"} if years < 13 else {"username"})

    with override_settings(MINIMUM_AGE=13):
        _rolled_back(run)


@pytest.mark.django_db
@given(birth_date=st.text(st.characters(exclude_characters="\x00", exclude_categories=["Cs"]), max_size=12))
@example("nonsense")
def test_with_no_age_set_a_birth_date_is_not_even_read(birth_date):
    def run():
        cache.clear()
        _way_in("signup")(_signup(birth_date=birth_date))
        person = User.objects.get(email=ADDRESS)
        assert (person.age_checked_on, person.age_asked_from) == (None, None)

    _rolled_back(run)


OUTCOMES = ["old enough", "too young", "no date", "not asked"]


@pytest.mark.django_db
@given(outcome=st.sampled_from(OUTCOMES), ahead=st.integers(-3, 3))
@example("old enough", 0)
@example("old enough", 2)
@example("too young", 0)
@example("no date", 0)
@example("not asked", 0)
def test_an_account_that_waits_opens_once_answered_or_is_gone(outcome, ahead):
    def run():
        mail.outbox.clear()
        person = User.objects.create_user(email=ADDRESS)
        day = timezone.localdate() + datetime.timedelta(days=ahead)
        User.objects.filter(pk=person.pk).update(age_asked_from=None if outcome == "not asked" else day)
        elsewhere = import_module(settings.SESSION_ENGINE).SessionStore()
        elsewhere.create()
        UserSession.objects.create(user=person, session_key=elsewhere.session_key, ip="127.0.0.1")
        client = Client()
        client.force_login(person)
        due = Headless(client).call("GET", "account:current_session").json()["data"]["user"].get("age_due")
        assert due == (None if outcome == "not asked" else day.isoformat() if ahead > 0 else "now")
        held = outcome != "not asked" and ahead <= 0
        assert client.get(SETTINGS).status_code == (403 if held else 200)

        birth_date = {"old enough": _born(20), "too young": _born(5), "no date": "2001-02-30", "not asked": _born(5)}
        response = client.post(ANSWER, {"birth_date": birth_date[outcome]}, content_type="application/json")

        if outcome == "no date":
            assert response.status_code == 400
            return
        assert response.json() == {"account_kept": outcome != "too young"}
        assert User.objects.filter(email=ADDRESS).exists() is (outcome != "too young")
        # Signed out on every device, with whatever each session held of them.
        assert elsewhere.exists(elsewhere.session_key) is (outcome != "too young")
        assert mail.outbox == []
        if outcome != "too young":
            assert client.get(SETTINGS).status_code == 200

    with override_settings(MINIMUM_AGE=13):
        _rolled_back(run)


@pytest.mark.django_db
@given(limit=st.sampled_from([0, 13]), asks=st.booleans(), days_old=st.sampled_from([0, 2]), owes=st.booleans())
@example(13, True, 0, False)
@example(13, True, 2, False)
@example(13, True, 2, True)
@example(13, False, 0, True)
@example(0, True, 0, True)
def test_the_stores_word_only_ever_takes_away_and_never_an_account_long_in_use(limit, asks, days_old, owes):
    def run():
        person = User.objects.create_user(email=ADDRESS)
        with pgtrigger.ignore():
            User.objects.filter(pk=person.pk).update(
                created_at=timezone.now() - datetime.timedelta(days=days_old),
                age_asked_from=timezone.localdate() if owes else None,
            )
        client = Client()
        client.force_login(person)
        session = Headless(client).call("GET", "account:current_session").json()["data"]["user"]
        assert session.get("store_age_check", False) is (asks and limit > 0)

        kept = client.post(STORE).json()["account_kept"]

        assert kept is not (asks and limit > 0 and (days_old == 0 or owes))
        assert User.objects.filter(email=ADDRESS).exists() is kept

    with override_settings(MINIMUM_AGE=limit, STORE_AGE_CHECK=asks):
        _rolled_back(run)
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.mark.django_db
@given(path=st.sampled_from([ANSWER, STORE]))
def test_support_signed_in_as_somebody_never_answers_for_them(path):
    def run():
        person = User.objects.create_user(email=ADDRESS)
        client = Client()
        client.force_login(person)
        session = client.session
        session[IMPERSONATOR_SESSION_KEY] = str(person.pk)
        session.save()
        assert client.get(SETTINGS).status_code == 200
        assert client.post(path, {"birth_date": _born(3)}, content_type="application/json").status_code == 403
        assert User.objects.filter(email=ADDRESS).exists()

    with override_settings(MINIMUM_AGE=13, STORE_AGE_CHECK=True):
        _rolled_back(run)
{%- endif %}


@pytest.mark.django_db
@given(is_staff=st.booleans(), is_superuser=st.booleans(), owed=st.booleans())
@example(False, True, False)  # The superuser made at setup.
@example(False, True, True)
@example(True, False, True)
@example(False, False, True)
def test_staff_are_never_asked_counted_or_deleted(is_staff, is_superuser, owed):
    def run():
        person = User.objects.create_user(email=ADDRESS, is_staff=is_staff, is_superuser=is_superuser)
        exempt = is_staff or is_superuser
        assert (person.age_asked_from is None) is exempt
        today = timezone.localdate()
        if owed:
            User.objects.filter(pk=person.pk).update(age_asked_from=today)
        assert without_an_answer(13, today).exists() is not exempt
        client = Client()
        client.force_login(person)
        assert client.get(SETTINGS).status_code == (200 if exempt else 403)

        answer = client.post(ANSWER, {"birth_date": _born(3)}, content_type="application/json")
        assert answer.json() == {"account_kept": exempt}
        if exempt:
            assert client.post(STORE).json() == {"account_kept": True}
        assert User.objects.filter(email=ADDRESS).exists() is exempt

    with override_settings(MINIMUM_AGE=13, STORE_AGE_CHECK=True):
        _rolled_back(run)


@pytest.mark.django_db
@given(limit=st.sampled_from([0, 16]), ahead=st.one_of(st.none(), st.integers(-2, 40)))
@example(0, 1)
@example(16, 1)
@example(16, None)
@example(16, -1)
def test_staff_ask_from_a_day_that_has_not_been_and_only_while_there_is_an_age(limit, ahead):
    def run():
        boss = User.objects.create_superuser(email="boss@example.test", password=PASSWORD)
        _verified(boss)
        person = User.objects.create_user(email=ADDRESS)
        # Accounts from before today: one made today without an answer is asked whatever staff do.
        with pgtrigger.ignore():
            User.objects.update(age_asked_from=None, created_at=timezone.now() - datetime.timedelta(days=2))
        client = Client()
        client.force_login(boss)
        Headless(client).prove()
        day = None if ahead is None else timezone.localdate() + datetime.timedelta(days=ahead)

        response = client.post(ASKING, {"day": day and day.isoformat()}, content_type="application/json")

        person.refresh_from_db()
        if ahead is not None and ahead < 0:
            assert response.status_code == 400
            assert person.age_asked_from is None
            return
        assert person.age_asked_from == (day if limit else None)
        shown = day.isoformat() if day and limit else None
        assert response.json() == {"minimum_age": limit, "people": 1 if limit else 0, "day": shown}
        # Whoever asks is staff, and is never shut out by it.
        boss.refresh_from_db()
        assert boss.age_asked_from is None
        assert client.get(ASKING).status_code == 200

    with override_settings(MINIMUM_AGE=limit):
        _rolled_back(run)


@pytest.mark.django_db
@given(limit=st.sampled_from([0, 13]), asks=st.booleans())
@example(13, True)
@example(13, False)
@example(0, True)
def test_the_config_names_the_age_and_the_regions_only_while_the_store_is_asked(limit, asks):
    with override_settings(MINIMUM_AGE=limit, STORE_AGE_CHECK=asks, STORE_AGE_REGIONS=["US"]):
        response = Client().get("/v0/app/config", HTTP_HOST=f"auth.{settings.PARENT_HOST}")
    account = response.json()["data"]["account"]
    asked = asks and limit > 0
    assert (account["minimum_age"], account["store_age_check"]) == (limit, asked)
    assert account["store_age_regions"] == (["US"] if asked else [])


@given(host=st.sampled_from(["api", "auth", "admin"]), path=st.text(max_size=20))
@example("api", "/v0/users/me/age/")
@example("auth", "/v0/app/config")
@example("admin", "/v0/users/me/")
def test_only_the_question_is_let_through_on_any_host(host, path):
    through = let_through(SimpleNamespace(host=SimpleNamespace(name=host), path=path))
    asked = path in ("/v0/users/me/age/", "/v0/app/config")
    assert through is (asked and host != "admin")


@pytest.mark.django_db
@given(name=st.sampled_from(["", "Ada"]))
def test_every_other_deletion_still_tells_its_person(name):
    def run():
        mail.outbox.clear()
        person = User.objects.create_user(email=ADDRESS, first_name=name)
        delete_by_staff(person, staff=person)
        assert [message.to for message in mail.outbox] == [[ADDRESS]]

    _rolled_back(run)
