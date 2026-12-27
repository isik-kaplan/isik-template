"""Who started a run and from where, and which runs somebody finds: whatever the request says and whoever asks."""

import uuid

import pytest
from django.conf import settings
from django.contrib.auth.models import Permission as PermissionRow
from django.test import Client, RequestFactory
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.tasks.choices import RunState
{%- if cookiecutter.impersonation != "excluded" %}
from isik.django.apps.tasks.starters import starter_of_context
{%- endif %}

from apps.common.links import api_path
from apps.tasks.models.task_run import TaskRun
from apps.tasks.starters import StartedFrom, came_from{% if cookiecutter.impersonation != "excluded" %}, starter{% endif %}
from apps.users.models.user import User


pytestmark = pytest.mark.django_db
RUNS = "tasks:task-runs-list"
HOSTS = {
    f"https://admin.{settings.PARENT_HOST}": "admin",
    f"https://{settings.PARENT_HOST}": "website",
    f"https://{settings.PARENT_HOST}:3000": "website",
    f"https://api.{settings.PARENT_HOST}": "api",
    f"https://{settings.PARENT_HOST}.evil.example": "api",
    "null": "api",
}


@given(origin=st.sampled_from([None, *HOSTS]), app=st.booleans())
@example(origin=None, app=False)
@example(origin=None, app=True)
def test_a_start_by_hand_says_which_client_sent_it(origin, app):
    headers = {**({"Origin": origin} if origin else {}), **({"X-Session-Token": "a"} if app else {})}

    assert came_from(RequestFactory().post("/", headers=headers)) == ("app" if app else HOSTS.get(origin, "api"))
{%- if cookiecutter.impersonation != "excluded" %}


@given(acting=st.sampled_from(["nobody", "somebody", "gone"]), context=st.booleans())
@example(acting="somebody", context=True)
@example(acting="gone", context=True)
@example(acting="nobody", context=False)
def test_a_run_names_whoever_really_acted_and_only_them(acting, context):
    support = User.objects.create_user(username=uuid.uuid4().hex, email=f"{uuid.uuid4().hex}@example.test")
    pks = {"nobody": None, "somebody": str(support.pk), "gone": str(uuid.uuid4())}
    given_context = {"user": None, "impersonator": pks[acting]} if context else None

    found = starter(given_context)

    expected = str(support.pk) if context and acting == "somebody" else None
    assert found.impersonator_id == expected
    assert (found.impersonator_name != "") == (expected is not None)
    assert found.via == starter_of_context(given_context).via
{%- endif %}


FIELDS = st.fixed_dictionaries(
    {
        "task_name": st.sampled_from(["ping", "send_account_mail"]),
        "state": st.sampled_from([state.value for state in RunState if state.value in ("succeeded", "failed", "lost")]),
        "via": st.sampled_from(StartedFrom.values),
        "mine": st.booleans(),
        "parent_task_id": st.sampled_from([None, "t-1"]),
    }
)
A_FILTER = st.sampled_from(["task", "state", "via", "person", "parent", None])


@given(drawn=st.lists(FIELDS, min_size=1, max_size=4), narrowed=A_FILTER, watching=st.booleans())
def test_a_list_holds_exactly_the_runs_asked_for_among_those_one_may_see(drawn, narrowed, watching):
    me = User.objects.create_user(username=uuid.uuid4().hex, email=f"{uuid.uuid4().hex}@example.test")
    if watching:
        me.user_permissions.add(PermissionRow.objects.get(codename="tasks:view:task_run"))
    client, now = Client(), timezone.now()
    client.force_login(me)
    runs = [
        TaskRun.objects.create(
            task_id=str(uuid.uuid4()),
            input={},
            queued_at=now,
            started_at=now,
            finished_at=now,
            person_id=str(me.pk) if fields["mine"] else None,
            **{name: value for name, value in fields.items() if name != "mine"},
        )
        for fields in drawn
    ]
    read = {"task": "task_name", "state": "state", "via": "via", "person": "person_id", "parent": "parent_task_id"}
    wanted = getattr(runs[0], read[narrowed]) if narrowed else None
    query = {narrowed: wanted} if wanted else {}

    found = {run["id"] for run in client.get(api_path(RUNS), {**query, "page_size": 100}).json()["results"]}

    ours = {str(run.pk) for run in runs if watching or run.person_id == str(me.pk)}
    matching = {str(run.pk) for run in runs if not wanted or getattr(run, read[narrowed]) == wanted}
    assert found & {str(run.pk) for run in runs} == ours & matching
    if not watching:
        assert found == ours & matching
