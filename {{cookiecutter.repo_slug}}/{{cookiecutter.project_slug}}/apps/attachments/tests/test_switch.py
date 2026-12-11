"""ATTACHMENTS__ENABLED: off, nothing is uploaded, listed or swept, and every file stays."""

import pytest
from isik.django.scheduling import Source, StaffMay, declared_tasks

from apps.common.links import api_path
from conftest import declare_switched_tasks


@pytest.mark.django_db
@pytest.mark.parametrize("route", ["attachments:attachments-list", "attachments:attachment-libraries-list"])
def test_nothing_of_the_attachments_answers_while_they_are_off(client, writer, settings, route):
    settings.ATTACHMENTS_ENABLED = False

    assert client.get(api_path(route)).status_code == 404


@pytest.mark.django_db
def test_the_same_staff_read_them_while_they_are_on(client, writer, settings):
    settings.ATTACHMENTS_ENABLED = True

    assert client.get(api_path("attachments:attachment-libraries-list")).status_code == 200


def test_unused_files_are_swept_daily_at_three_only_while_attachments_are_on(monkeypatch, settings):
    settings.ATTACHMENTS_ENABLED = False
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off", signup_open=False)
    assert "sweep_unused_attachments" not in declared_tasks()

    settings.ATTACHMENTS_ENABLED = True
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off", signup_open=False)

    task = declared_tasks()["sweep_unused_attachments"]
    assert (task.task, task.crontab, task.staff_may, task.on_restart, str(task.title), str(task.description)) == (
        "sweep_unused_attachments",
        "0 3 * * *",
        StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE,
        Source.DATABASE,
        "Sweep unused attachments",
        "Deletes uploaded images that no draft or document uses any more.",
    )
