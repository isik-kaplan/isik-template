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


def test_no_deploy_undoes_what_staff_changed_of_the_projects_own(every_switch_on):
    for name, task in declared_tasks().items():
        assert name.startswith("isik.") or task.on_restart == Source.DATABASE, name


def test_isiks_own_tasks_keep_the_pace_isik_gives_them():
    """Delivery, recovery and deletion run on time only at isik's pace: staff may pause them, never slow them. When old
    runs go is theirs to say, though."""
    for name, task in declared_tasks().items():
        if name.startswith("isik.") and name != "isik.tasks.clean_up":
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
    ("oauth_provider_mode", "declared"),
    [
        ("off", {"remove_unverified_accounts"}),
{%- if cookiecutter.oauth_provider == "excluded" %}
        # Generated without the provider: no mode brings the token cleanup back.
        ("approval", {"remove_unverified_accounts"}),
        ("auto", {"remove_unverified_accounts"}),
{%- else %}
        ("approval", {"clear_expired_tokens", "remove_unverified_accounts"}),
        ("auto", {"clear_expired_tokens", "remove_unverified_accounts"}),
{%- endif %}
    ],
)
def test_a_housekeeping_task_is_declared_only_while_its_feature_is_on(
    monkeypatch, settings, oauth_provider_mode, declared
):
    """Undeclared, beat never sends it and staff never see it. Who may sign up is a site setting, so that cleanup
    always is."""
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode=oauth_provider_mode)

    assert {"clear_expired_tokens", "remove_unverified_accounts"} & set(declared_tasks()) == declared


@pytest.mark.parametrize(("required", "declared"), [("site", True), ("staff", False)])
def test_the_second_factor_reminders_are_declared_while_the_site_may_set_a_start_date(
    monkeypatch, settings, required, declared
):
    settings.MFA_ENABLED, settings.MFA_REQUIRED, settings.MFA_REQUIRED_FROM = True, required, ""
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

    assert ("remind_of_second_factor" in declared_tasks()) is declared


def test_the_second_factor_reminders_go_daily_at_nine_once_a_start_date_is_set(monkeypatch, settings):
    settings.MFA_ENABLED = True
    settings.MFA_REQUIRED_FROM = "2030-06-01"
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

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


def test_the_email_domain_lists_are_read_again_each_night(every_switch_on):
    task = declared_tasks()["refresh_email_domain_lists"]
    assert (task.task, task.crontab, task.staff_may, task.on_restart, str(task.title), str(task.description)) == (
        "refresh_email_domain_lists",
        "15 1 * * *",
        StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE,
        Source.DATABASE,
        "Refresh the email domain lists",
        "Reads again each list of email domains that comes from a link.",
    )


def test_one_off_notices_go_out_each_minute_at_a_pace_staff_cannot_change(every_switch_on):
    task = declared_tasks()["send_one_off_notices"]
    assert (task.task, task.crontab, task.staff_may, task.on_restart, str(task.title), str(task.description)) == (
        "send_one_off_notices",
        "* * * * *",
        StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW,
        Source.DATABASE,
        "Send one-off notices",
        "Writes the next batch of each one-off notice that is on its way.",
    )
{%- if cookiecutter.offline != "excluded" %}


def test_the_offline_log_is_pruned_daily_even_while_offline_is_off(monkeypatch, settings):
    settings.OFFLINE = False
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

    task = declared_tasks()["prune_sync_log"]
    assert (task.task, task.crontab, task.staff_may, task.on_restart, str(task.title), str(task.description)) == (
        "prune_sync_log",
        "30 2 * * *",
        StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE,
        Source.DATABASE,
        "Prune the offline log",
        "Deletes changes older than a device may stay offline. One gone longer starts afresh.",
    )
{%- endif %}
