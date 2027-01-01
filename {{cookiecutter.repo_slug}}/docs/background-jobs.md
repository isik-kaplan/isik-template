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

Tasks that wait are kept on the `broker_data` volume, so they outlast a deploy. RabbitMQ takes its user and password
from `.env` only while that volume is empty. To change the password later, run
`docker compose exec broker rabbitmqctl change_password <user> <password>`, put it in `.env`, and run
`docker compose up -d`.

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

## What has run

**Task runs** in the admin lists what ran: who or what started it and from where, what it was given, what came of it,
and how far it is while it runs. **Tasks** lists every task there is, with which of its runs are written down and for how
long. Seeing both takes `tasks:view:task_run`, and changing what is kept `tasks:manage:task`; everybody can read the runs
they started themselves over the API.

A task is described in `apps/tasks/declared.py`. One that isn't is still recorded, under its Celery name and with its
input hidden:

```python
adopt_task(
    "send_weekly_report",
    title=_("Send the weekly report"),
    secret=[],
    may_start=[Permission.REPORTS_SEND, any_of(Permission.REPORTS_SEE, Permission.TASKS_MANAGE_TASK)],
    may_start_if=lambda user, kwargs: user.is_active,
    one_at_a_time=EVERYWHERE,
)
```

- `secret` names the arguments never written down. It is required, so nobody forgets to think about it.
- `may_start` is who may start it by hand: a list needs all of them, `any_of()` one. Without it nobody can, superusers
  included. `may_start_if` also has to agree, and holds for superusers too.
- `log` says which runs are kept: `ALWAYS`, `WHEN_USEFUL` for a task that mostly finds nothing to do and returns
  `NOTHING_DONE` then, `FAILURES`, or `NEVER`. Staff can choose another in the admin, unless it is `NEVER`.
- `declare_task` describes a new task and makes it one at once, in place of `@shared_task`.
- `runs.progress(done, total)` inside a task shows how far it is, and stops it there once somebody asked it to.
- `runs.attach_file(content, name)` keeps a file with the run; the task then says `files=True`, and `keep_files_for` how
  long.

Runs are kept for good. The scheduled task **isik.tasks.clean_up** deletes those past their time; it is paused until
somebody resumes it. A finished run can't be changed, not even by the code. An erased person's name leaves the runs they
started; the runs stay.

## Watch out for

- Hand `.delay()` ids, not objects: the task reads the row as it is when it runs.
- Staff see the tasks; pausing, running and moving one takes `scheduling:manage:scheduled_task`.
- A task declared inside `declare_switched_tasks()` exists only while its feature is on.
