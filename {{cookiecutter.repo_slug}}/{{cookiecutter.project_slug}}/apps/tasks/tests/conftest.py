import uuid

import pytest
from django.utils import timezone

from apps.tasks.models.task_run import TaskRun
from apps.users.tests.conftest import alice, signed_in  # noqa: F401 - shared with the users app's tests


@pytest.fixture
def ran(db):
    """Writes a run as isik would have, ended unless told otherwise."""

    def make(task_name="ping", **fields):
        now = timezone.now()
        given = {
            "task_id": str(uuid.uuid4()),
            "state": "succeeded",
            "via": "code",
            "input": {},
            "queued_at": now,
            "started_at": now,
            "finished_at": now,
        }
        return TaskRun.objects.create(task_name=task_name, **{**given, **fields})

    return make
