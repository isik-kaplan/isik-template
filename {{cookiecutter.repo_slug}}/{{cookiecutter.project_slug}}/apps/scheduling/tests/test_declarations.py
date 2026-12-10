"""What the project schedules beside isik's, and what staff may do to its own."""

from datetime import timedelta

import pytest
from django.conf import settings as django_settings
from isik.django.apps.common.checks import Check, CheckOption
from isik.django.scheduling import Source, StaffMay, declared_tasks

from conftest import declare_switched_tasks


def test_a_due_account_is_deleted_within_the_hour_its_grace_period_ends():
    """isik gives the sweep no schedule of its own: without this one, nothing deletes anybody."""
    assert declared_tasks()["isik.accounts.sweep_deletions"].every == timedelta(hours=1)


def test_staff_may_pause_run_and_reschedule_the_projects_housekeeping(every_switch_on):
    for name in ({% if cookiecutter.oauth_provider != "excluded" %}"clear_expired_tokens", "remove_unverified_accounts"{% else %}"remove_unverified_accounts",{% endif %}):
        task = declared_tasks()[name]
        assert (task.task, task.staff_may, task.on_restart) == (
            name,
            StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE,
            # A schedule staff moved stays moved after a deploy.
            Source.DATABASE,
        )


def test_isiks_own_tasks_keep_the_pace_isik_gives_them():
    """Delivery, recovery and deletion run on time only at isik's pace: staff may pause them, never slow them."""
    for name, task in declared_tasks().items():
        if name.startswith("isik."):
            assert not task.staff_may & StaffMay.RESCHEDULE, name


def test_every_task_says_what_it_is_and_the_check_holds_new_ones_to_it(every_switch_on):
    """isik.E033 refuses a task with no title or description, so the admin never shows a bare name."""
    checks = django_settings.ISIK["DJANGO"]["CHECKS"]
    assert checks[Check.SCHEDULED_TASK_DESCRIPTIONS] == {CheckOption.ENABLED: True}
    for task in declared_tasks().values():
        assert task.title and task.description, task.name
    # The project's own, in the words staff read them in.
    said = {name: (str(task.title), str(task.description)) for name, task in declared_tasks().items()}
{%- if cookiecutter.oauth_provider != "excluded" %}
    assert said["clear_expired_tokens"] == (
        "Clear expired tokens",
        "Deletes OAuth access, refresh and grant tokens that have expired.",
    )
{%- endif %}
    assert said["remove_unverified_accounts"] == (
        "Remove unverified signups",
        "Deletes signups whose email link expired unused, so their address is free again.",
    )


@pytest.mark.parametrize(
    ("oauth_provider_mode", "signup_open", "declared"),
    [
        ("off", False, set()),
{%- if cookiecutter.oauth_provider == "excluded" %}
        # Generated without the provider: no mode brings the token cleanup back.
        ("approval", False, set()),
        ("auto", True, {"remove_unverified_accounts"}),
{%- else %}
        ("approval", False, {"clear_expired_tokens"}),
        ("auto", True, {"clear_expired_tokens", "remove_unverified_accounts"}),
{%- endif %}
        ("off", True, {"remove_unverified_accounts"}),
    ],
)
def test_a_housekeeping_task_is_declared_only_while_its_feature_is_on(
    monkeypatch, settings, oauth_provider_mode, signup_open, declared
):
    """Undeclared, beat never sends it and staff never see it."""
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode=oauth_provider_mode, signup_open=signup_open)

    assert {"clear_expired_tokens", "remove_unverified_accounts"} & set(declared_tasks()) == declared


def test_the_second_factor_reminders_go_daily_at_nine_once_a_start_date_is_set(monkeypatch, settings):
    settings.MFA_ENABLED = True
    settings.MFA_REQUIRED_FROM = "2030-06-01"
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off", signup_open=False)

    task = declared_tasks()["remind_of_second_factor"]
    assert (task.task, task.crontab, task.staff_may, task.on_restart, str(task.title), str(task.description)) == (
        "remind_of_second_factor",
        "0 9 * * *",
        StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE,
        Source.DATABASE,
        "Remind people to set up two-factor",
        "Tells everybody who will need two-factor authentication from MFA__REQUIRED_FROM and has none yet: "
        "once when it starts to cover them, a week before, and the day before.",
    )
