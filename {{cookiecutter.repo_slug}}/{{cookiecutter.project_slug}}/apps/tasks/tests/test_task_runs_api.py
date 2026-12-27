"""The history over the API: whose runs somebody sees, what narrows it, and what they may do to one."""

import datetime

import pytest
from django.contrib.auth.models import Permission as PermissionRow

from apps.common.links import api_path
from apps.tasks.models.task_run import TaskRun
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
from apps.users.models.user import User
{%- endif %}


RUNS = "tasks:task-runs-list"


def _hold(user, *names):
    user.user_permissions.add(*PermissionRow.objects.filter(codename__in=names))


def _found(client, **query):
    return [run["id"] for run in client.get(api_path(RUNS), query).json()["results"]]


@pytest.fixture
def watcher(signed_in):
    _hold(signed_in, "tasks:view:task_run")
    return signed_in


def test_somebody_sees_the_runs_they_started_and_no_others(client, signed_in, ran):
    own = ran(person_id=str(signed_in.pk), person_name="Me")
    other = ran(person_id="somebody-else")

    assert _found(client) == [str(own.pk)]
    assert client.get(api_path("tasks:task-runs-detail", other.pk)).status_code in (403, 404)


def test_whoever_may_see_every_run_does(client, watcher, ran):
    runs = {str(ran().pk), str(ran("send_account_mail").pk)}
    assert set(_found(client)) == runs


@pytest.mark.parametrize(
    ("query", "fields"),
    [
        ({"task": "send_account_mail"}, {"task_name": "send_account_mail"}),
        ({"state": "failed"}, {"state": "failed"}),
        ({"via": "admin"}, {"via": "admin"}),
        ({"person": "p-1"}, {"person_id": "p-1"}),
        ({"parent": "t-1"}, {"parent_task_id": "t-1"}),
        ({"search": "unreachable"}, {"error": "The server was unreachable."}),
        ({"search": "Grace"}, {"person_name": "Grace Hopper"}),
    ],
)
def test_each_filter_leaves_only_what_it_asks_for(client, watcher, ran, query, fields):
    wanted = ran(**fields)
    ran()
    assert _found(client, **query) == [str(wanted.pk)]


def test_the_days_count_whole(client, watcher, ran):
    run = ran()
    day = TaskRun.objects.get(pk=run.pk).created_at.date()
    before, after = (str(day + datetime.timedelta(days=days)) for days in (-1, 1))

    assert _found(client, queued_from=str(day), queued_until=str(day)) == [str(run.pk)]
    assert _found(client, queued_from=after) == []
    assert _found(client, queued_until=before) == []


def test_starting_one_by_hand_takes_its_own_permission(client, watcher):
    refused = client.post(api_path(RUNS), {"task": "ping"}, content_type="application/json")
    assert refused.status_code == 403
    assert "tasks:manage:task" in str(refused.json())

    _hold(watcher, "tasks:manage:task")
    started = client.post(api_path(RUNS), {"task": "ping"}, content_type="application/json")
    assert started.status_code == 201, started.json()
    run = TaskRun.objects.get(pk=started.json()["id"])
    assert (run.task_name, run.person_id, run.via) == ("ping", str(watcher.pk), "api")
{%- if cookiecutter.impersonation != "excluded" %}


def test_one_started_by_support_names_both(client, watcher):
    _hold(watcher, "tasks:manage:task")
    ada = User.objects.create_user(username="ada", email="ada@example.test")
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(ada.pk)
    session.save()

    started = client.post(api_path(RUNS), {"task": "ping"}, content_type="application/json")

    run = TaskRun.objects.get(pk=started.json()["id"])
    assert (run.person_id, run.impersonator_id) == (str(watcher.pk), str(ada.pk))
{%- endif %}
