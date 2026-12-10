import pytest

from apps.users.models import User
from apps.users.phone_check import nobody_is_locked_out_by_requiring_a_number as check


@pytest.mark.django_db
def test_requiring_numbers_is_refused_while_an_active_account_has_none(settings):
    settings.PHONE = "required"
    User.objects.create_user(username="alice", email="alice@example.test", password="x")
    User.objects.create_user(username="bob", email="bob@example.test", password="x")
    User.objects.create_user(username="carol", email="carol@example.test", password="x", phone="+15555550101")

    (error,) = check(None, databases=["default"])

    assert (error.id, error.msg, error.hint) == (
        "users.E001",
        "2 active account(s) have no phone number, and numbers are required: they could not sign in.",
        "Generate with phone optional, or switch ACCOUNTS__PHONE__ENABLED on with numbers optional until "
        "every account has one, then require them.",
    )


@pytest.mark.django_db
def test_an_inactive_account_without_a_number_is_left_alone(settings):
    settings.PHONE = "required"
    User.objects.create_user(username="alice", email="alice@example.test", password="x", is_active=False)

    assert check(None, databases=["default"]) == []


@pytest.mark.django_db
@pytest.mark.parametrize("phone", ["optional", "none"])
def test_nothing_is_refused_while_numbers_are_not_required(settings, phone):
    settings.PHONE = phone
    User.objects.create_user(username="alice", email="alice@example.test", password="x")

    assert check(None, databases=["default"]) == []


def test_it_asks_nothing_of_a_check_run_without_the_database(settings):
    settings.PHONE = "required"

    assert check(None) == []


@pytest.mark.django_db
def test_a_database_not_migrated_yet_locks_nobody_out(settings, monkeypatch):
    settings.PHONE = "required"
    monkeypatch.setattr("apps.users.phone_check.connection.introspection.table_names", lambda: [])

    assert check(None, databases=["default"]) == []
