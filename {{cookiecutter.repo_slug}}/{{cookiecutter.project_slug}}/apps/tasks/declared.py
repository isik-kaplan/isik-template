"""What runs in the background: each task's name for staff, which of its arguments are never written down, and which of
its runs are. A task left out is still recorded, by its Celery name and with its input hidden.

The project's own keep `@shared_task` where they are; `declare_task` does both at once (docs/background-jobs.md)."""

from django.utils.translation import gettext_lazy as _
from isik.django import scheduling
from isik.django.apps.tasks.choices import Log
from isik.django.apps.tasks.declarations import EVERYWHERE, adopt_task

from apps.users.permissions import Permission


# One a person or a row, each with a record of its own elsewhere: only what went wrong is news here.
ONE_EACH = Log.FAILURES

# What beat runs, by the title and description staff know it by from Scheduled tasks. Most find nothing to do.
for scheduled in scheduling.declared_tasks().values():
    adopt_task(
        scheduled.task,
        title=scheduled.title,
        description=scheduled.description,
        secret=[],
        log=Log.WHEN_USEFUL,
    )

adopt_task(
    "ping",
    title=_("Check the workers"),
    description=_("Does nothing but answer, to show that background tasks run."),
    secret=[],
    may_start=Permission.TASKS_MANAGE_TASK,
    one_at_a_time=EVERYWHERE,
)
adopt_task(
    "send_account_mail",
    title=_("Send an account email"),
    description=_("Mails somebody a link or a code they asked for, or tells them of a change to their account."),
    # A link to reset a password is in all of them.
    secret=["subject", "text", "html", "recipient"],
)
adopt_task(
    "refresh_email_domain_list",
    title=_("Refresh an email domain list"),
    description=_("Reads one list of email domains again from its link."),
    secret=[],
)
adopt_task(
    "tell_the_people_a_rung_signed_out",
    title=_("Tell people they were signed out"),
    description=_("Notifies everybody a change of who may sign in has signed out."),
    secret=[],
)
adopt_task(
    "warn_inactive_account",
    title=_("Warn about an unused account"),
    description=_("Tells one person their account will be deleted if they don't use it."),
    secret=[],
)
adopt_task(
    "delete_inactive_account",
    title=_("Delete an unused account"),
    description=_("Deletes one account whose warning has run out."),
    secret=[],
)
adopt_task(
    "isik.notifications.fan_out_shard",
    title=_("Send a notification to part of its people"),
    secret=[],
    log=ONE_EACH,
)
adopt_task(
    "isik.notifications.send",
    title=_("Deliver a notification"),
    description=_("Sends one notification to one person, by email or to a phone."),
    secret=[],
    log=ONE_EACH,
)
adopt_task(
    "isik.inbound.process",
    title=_("Process an inbound webhook"),
    secret=[],
    log=ONE_EACH,
)
{%- if cookiecutter.data_export != "excluded" %}
adopt_task(
    "isik.exports.build",
    title=_("Prepare a copy of somebody's data"),
    secret=[],
)
{%- endif %}
