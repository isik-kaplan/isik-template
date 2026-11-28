"""What the project schedules beside isik's, and what staff may do to its own."""

from datetime import timedelta

import pytest
from isik.django.scheduling import StaffMay, declared_tasks

from conftest import declare_switched_tasks


def test_a_due_account_is_deleted_within_the_hour_its_grace_period_ends():
    """isik gives the sweep no schedule of its own: without this one, nothing deletes anybody."""
    assert declared_tasks()["isik.accounts.sweep_deletions"].every == timedelta(hours=1)


def test_staff_may_pause_and_run_the_projects_housekeeping_but_not_reschedule_it(every_switch_on):
    for name in ("clear_expired_tokens", "remove_unverified_accounts"):
        task = declared_tasks()[name]
        assert (task.task, task.staff_may) == (name, StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW)


@pytest.mark.parametrize(
    ("oauth_provider_mode", "signup_open", "declared"),
    [
        ("off", False, set()),
        ("approval", False, {"clear_expired_tokens"}),
        ("auto", True, {"clear_expired_tokens", "remove_unverified_accounts"}),
        ("off", True, {"remove_unverified_accounts"}),
    ],
)
def test_a_housekeeping_task_is_declared_only_while_its_feature_is_on(
    monkeypatch, settings, oauth_provider_mode, signup_open, declared
):
    """Undeclared, beat never sends it and staff never see it."""
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode=oauth_provider_mode, signup_open=signup_open)

    assert {"clear_expired_tokens", "remove_unverified_accounts"} & set(declared_tasks()) == declared
