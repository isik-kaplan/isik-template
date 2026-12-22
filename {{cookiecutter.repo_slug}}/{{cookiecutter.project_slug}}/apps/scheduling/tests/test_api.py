"""Staff see beat's tasks; holders of the permission do to each what its declaration allows; nobody else sees them."""

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from isik.django.apps.scheduling.state import reconcile

from apps.common.links import api_path
from apps.users.permissions import Permission

from {{ cookiecutter.project_slug }}.celery import app


TASKS = api_path("scheduling:scheduled-tasks-list")


def _action(name, action):
    return api_path(f"scheduling:scheduled-tasks-{action}", name)


def _may_manage(user):
    user.user_permissions.add(PermissionRow.objects.get(codename=Permission.SCHEDULING_MANAGE_SCHEDULED_TASK))


@pytest.fixture
def looking(signed_in, every_switch_on):
    """Staff with no permission: they see the tasks and nothing more."""
    reconcile(restart=False)
    signed_in.is_staff = True
    signed_in.save(update_fields=["is_staff"])
    return signed_in


@pytest.fixture
def staff(looking):
    """Staff who may act on the tasks."""
    _may_manage(looking)
    return looking


@pytest.mark.django_db
def test_staff_see_every_task_with_what_they_may_do_to_it(client, staff):
    tasks = {task["name"]: task for task in client.get(TASKS).json()["results"]}

    assert tasks["remove_unverified_accounts"]["code"]["crontab"] == "0 0 * * *"
    assert tasks["remove_unverified_accounts"]["may"] == ["view", "pause", "run_now", "reschedule"]
    assert tasks["isik.features.sweep"]["effective"]["every"] == 3600
    # Named for people as well as by the name beat knows it by.
    assert tasks["remove_unverified_accounts"]["title"] == "Remove unverified signups"
    assert tasks["remove_unverified_accounts"]["description"].startswith("Deletes signups")


@pytest.mark.django_db
def test_somebody_who_is_not_staff_sees_none_of_them(client, signed_in):
    assert client.get(TASKS).status_code == 403


@pytest.mark.django_db
def test_staff_without_the_permission_see_the_tasks_but_act_on_none(client, looking):
    assert client.get(TASKS).status_code == 200
    response = client.post(_action("remove_unverified_accounts", "pause"))

    assert response.status_code == 403
    assert response.json()["detail"] == "Only staff may see this, and changing it takes its own permission."


@pytest.mark.django_db
def test_the_permission_acts_on_them_without_being_staff(client, signed_in, every_switch_on):
    reconcile(restart=False)
    _may_manage(signed_in)

    response = client.post(_action("remove_unverified_accounts", "pause"))

    assert (response.status_code, response.json()["effective"]["paused"]) == (200, True)


@pytest.mark.django_db
def test_a_paused_task_stays_paused_until_resumed(client, staff):
    paused = client.post(_action("remove_unverified_accounts", "pause"))
    resumed = client.post(_action("remove_unverified_accounts", "resume"))

    assert (paused.status_code, paused.json()["effective"]["paused"]) == (200, True)
    assert resumed.json()["effective"]["paused"] is False


@pytest.mark.django_db
def test_a_tasks_history_lists_each_pause_and_resume_newest_first(client, staff):
    client.post(_action("remove_unverified_accounts", "pause"))
    client.post(_action("remove_unverified_accounts", "resume"))

    events = client.get(_action("remove_unverified_accounts", "history")).json()["results"]

    assert [event["action"] for event in events[:2]] == ["update", "update"]


@pytest.mark.django_db
def test_running_a_task_now_sends_it_and_says_when(client, staff, monkeypatch):
    sent = []
    monkeypatch.setattr(app, "send_task", lambda name, **options: sent.append(name))

    response = client.post(_action("remove_unverified_accounts", "run"))

    assert response.status_code == 200
    assert response.json()["run_by_hand_at"] is not None
    assert sent == ["remove_unverified_accounts"]


@pytest.mark.django_db
def test_staff_move_a_daily_task_to_another_hour_and_back(client, staff):
    task = client.get(_action("remove_unverified_accounts", "detail"))

    moved = client.patch(
        _action("remove_unverified_accounts", "detail"),
        {"crontab": "30 4 * * *"},
        content_type="application/json",
        HTTP_IF_MATCH=task["ETag"],
    )
    reset = client.post(_action("remove_unverified_accounts", "reset"))

    assert moved.status_code == 200
    assert (moved.json()["effective"]["crontab"], moved.json()["code"]["crontab"]) == ("30 4 * * *", "0 0 * * *")
    assert moved.json()["may"] == ["view", "pause", "run_now", "reschedule"]
    assert reset.json()["effective"]["crontab"] == "0 0 * * *"


@pytest.mark.django_db
def test_what_a_declaration_does_not_allow_is_refused(client, staff):
    """isik's own keep their pace: staff may pause them, not slow them."""
    task = client.get(_action("isik.features.sweep", "detail"))

    response = client.patch(
        _action("isik.features.sweep", "detail"),
        {"every": 60},
        content_type="application/json",
        HTTP_IF_MATCH=task["ETag"],
    )

    assert response.status_code == 403
