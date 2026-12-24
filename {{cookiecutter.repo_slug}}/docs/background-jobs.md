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

## How many run at once

The worker runs two tasks at once, each in a process of its own, set by `{{ cookiecutter.config_prefix }}__WORKER__CONCURRENCY`.
Left to itself Celery starts one per CPU core, and each holds about 115 MB while idle: 1 GB on a server with 8 cores.

Raise it when tasks wait for their turn:

- Mails, notices or webhooks go out late while the server's CPU is idle.
- `docker compose exec broker rabbitmqctl list_queues name messages_ready` keeps showing tasks waiting.
- Slow tasks fill every process, so quick ones wait behind them.{% if cookiecutter.data_export != "excluded" %} Preparing somebody's data may take minutes, and
  two at once hold up everything else.{% endif %}

Allow 125 MB for each process you add, and more if your own tasks load a lot. Tasks that mostly wait, for a mail
server or somebody's webhook, can go above the number of cores. Tasks that compute gain nothing beyond it. Restart
the worker after changing it: `docker compose up -d worker`.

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
