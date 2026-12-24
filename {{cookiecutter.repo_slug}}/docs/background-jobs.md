# Background jobs and scheduled tasks

Slow work runs outside the request, and housekeeping runs on a schedule. Staff see each scheduled task in the admin's
**Scheduled tasks**: when it runs, how its last runs went, and what it does.

Tasks are Celery tasks over RabbitMQ (`broker`), run by `worker`; `scheduler` runs Celery beat
on isik's scheduler, from the tasks declared in `apps/scheduling/declarations.py`; staff pause or run them from the
admin's Scheduled tasks. Every task takes
`base=OnCommitTask`, so it is dispatched once the transaction that asked for it commits, and its
history rows name whoever caused it.

Nothing reloads code on its own, the worker included: after changing the backend, run
`docker compose restart backend worker scheduler`, or a task or webhook handled before that runs the old code.

## Adding a task

```python
# apps/reports/tasks.py
from celery import shared_task

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


@shared_task(name="send_weekly_report", base=OnCommitTask)
def send_weekly_report(): ...
```

To run it on a schedule, declare it in `apps/scheduling/declarations.py`:

```python
scheduled_task(
    "send_weekly_report",
    task="send_weekly_report",
    crontab="0 6 * * 1",
    staff_may=HOUSEKEEPING,
    on_restart=KEPT,
    title=_("Send the weekly report"),
    description=_("Mails last week's numbers to everybody who asked for them."),
)
```

`staff_may` says what staff may do to it: `HOUSEKEEPING` lets them pause, run and reschedule it. With `KEPT`, a schedule
they changed outlasts a restart. The title and description are required, since staff read them.

## Watch out for

- Hand `.delay()` ids, not objects: the task reads the row as it is when it runs.
- Staff see the tasks; pausing, running and moving one takes `scheduling:manage:scheduled_task`.
- A task declared inside `declare_switched_tasks()` exists only while its feature is on.
