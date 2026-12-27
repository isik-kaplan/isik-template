"""The project's scheduled tasks, and its changes to isik's: what beat runs, and what staff may do to each.

Imports no models: isik imports it wherever the declarations are read, beat's start included."""

from datetime import timedelta

from django.conf import settings
from django.utils.translation import gettext_lazy as _
from isik.django.scheduling import Source, StaffMay, override_scheduled_task, scheduled_task


# The project's own are daily housekeeping: staff may move the hour to the quietest one for its users. isik's are
# left as isik declares them: their pace is what keeps notifications flowing and deletions on time.
HOUSEKEEPING = StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE
# What staff saved outlasts a restart: isik's default puts the code's schedule back at each one, undoing a move.
KEPT = Source.DATABASE


def declare_switched_tasks():
    """Only where their feature is on: a task left undeclared neither runs nor shows to staff."""
{%- if cookiecutter.oauth_provider != "excluded" %}
    if settings.OAUTH_PROVIDER_MODE != "off":
        # Daily: the token tables stay correct however large they grow.
        scheduled_task(
            "clear_expired_tokens",
            task="clear_expired_tokens",
            crontab="0 0 * * *",
            staff_may=HOUSEKEEPING,
            on_restart=KEPT,
            title=_("Clear expired tokens"),
            description=_("Deletes OAuth access, refresh and grant tokens that have expired."),
        )
{%- endif %}
    # Daily: an address held by a signup that never proved it is released within a day of its link expiring.
    scheduled_task(
        "remove_unverified_accounts",
        task="remove_unverified_accounts",
        crontab="0 0 * * *",
        staff_may=HOUSEKEEPING,
        on_restart=KEPT,
        title=_("Remove unverified signups"),
        description=_("Deletes signups whose email link expired unused, so their address is free again."),
    )

    # Declared even while temporary addresses are let in: the lists are ready when that changes.
    scheduled_task(
        "refresh_email_domain_lists",
        task="refresh_email_domain_lists",
        crontab="15 1 * * *",
        staff_may=HOUSEKEEPING,
        on_restart=KEPT,
        title=_("Refresh the email domain lists"),
        description=_("Reads again each list of email domains that comes from a link."),
    )

    # Each minute: a planned outage is worth little told late.
    scheduled_task(
        "send_one_off_notices",
        task="send_one_off_notices",
        crontab="* * * * *",
        staff_may=StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW,
        on_restart=KEPT,
        title=_("Send one-off notices"),
        description=_("Writes the next batch of each one-off notice that is on its way."),
    )

    # Declared even while it is off: a run then forgets the warnings sent before.
    scheduled_task(
        "sweep_inactive_accounts",
        task="sweep_inactive_accounts",
        crontab="0 4 * * *",
        staff_may=HOUSEKEEPING,
        on_restart=KEPT,
        title=_("Delete unused accounts"),
        description=_(
            "Warns people whose account has not been used for a long time, and deletes it if they still don't use it. "
            "Does nothing while deleting unused accounts is off."
        ),
    )

{%- if cookiecutter.__attachments != "excluded" %}
    if settings.ATTACHMENTS_ENABLED:
        # Daily: an image dropped from every draft is deleted a day or two later.
        scheduled_task(
            "sweep_unused_attachments",
            task="sweep_unused_attachments",
            crontab="0 3 * * *",
            staff_may=HOUSEKEEPING,
            on_restart=KEPT,
            title=_("Sweep unused attachments"),
            description=_("Deletes uploaded images that no draft or document uses any more."),
        )
    # Daily: a text changed past its model's save, or an action that failed, is set right within a day.
    scheduled_task(
        "repair_reference_uses",
        task="repair_reference_uses",
        crontab="30 3 * * *",
        staff_may=HOUSEKEEPING,
        on_restart=KEPT,
        title=_("Repair references"),
        description=_("Corrects the record of which texts name what, and runs again whatever failed when one did."),
    )
{%- endif %}

{%- if cookiecutter.offline != "excluded" %}

    # Declared even while it is off: the database logs changes all the same.
    scheduled_task(
        "prune_sync_log",
        task="prune_sync_log",
        crontab="30 2 * * *",
        staff_may=HOUSEKEEPING,
        on_restart=KEPT,
        title=_("Prune the offline log"),
        description=_("Deletes changes older than a device may stay offline. One gone longer starts afresh."),
    )
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

    if settings.LEGAL_DOCUMENTS_ENABLED:
        # Each minute, a batch: the pace is what keeps other mail moving, so it isn't staff's to change.
        scheduled_task(
            "mail_new_legal_versions",
            task="mail_new_legal_versions",
            crontab="* * * * *",
            staff_may=StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW,
            on_restart=KEPT,
            title=_("Mail people about new legal versions"),
            description=_(
                "Tells everybody with an account about a newly published version of a legal document, a hundred at a "
                "time. Finds nothing to do once they all know."
            ),
        )
{%- endif %}

    # Under site, the admin may set a day at any time; with none, the task finds nobody to remind.
    if settings.MFA_ENABLED and (settings.MFA_REQUIRED_FROM or settings.MFA_REQUIRED == "site"):
        # Daily: a reminder goes out on the day it's due, whichever hour that is.
        scheduled_task(
            "remind_of_second_factor",
            task="remind_of_second_factor",
            crontab="0 9 * * *",
            staff_may=HOUSEKEEPING,
            on_restart=KEPT,
            title=_("Remind people to set up two-factor"),
            description=_(
                "Tells everybody who will need two-factor authentication from MFA__REQUIRED_FROM and has none yet: "
                "once when it starts to cover them, a week before, and the day before."
            ),
        )
{%- if cookiecutter.billing != "excluded" %}

    if settings.BILLING_ENABLED:
        # Hourly, so everybody hears a day ahead, whichever hour their trial ends. Not theirs to reschedule: a day
        # between runs would tell some only minutes before.
        scheduled_task(
            "remind_of_trials_ending",
            task="remind_of_trials_ending",
            crontab="0 * * * *",
            staff_may=StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW,
            on_restart=KEPT,
            title=_("Remind people their free trial is ending"),
            description=_("Tells everybody whose free trial becomes a paid subscription within a day, once."),
        )
{%- endif %}


declare_switched_tasks()
# Hourly: an account is deleted within the hour its grace period ends. isik gives it no schedule of its own.
override_scheduled_task("isik.accounts.sweep_deletions", every=timedelta(hours=1))
{% if cookiecutter.data_export != "excluded" -%}
# Quarter-hourly: a copy of somebody's data goes soon after it runs out. isik gives it no schedule of its own.
override_scheduled_task("isik.exports.sweep", every=timedelta(minutes=15))
{% endif -%}
# Hourly, not isik's minute: SWEEP next_boundary runs it at each boundary, so this only catches a run the broker lost.
override_scheduled_task("isik.features.sweep", every=timedelta(hours=1))
# Quarter-hourly: a file goes soon after its day, and a run a stopped worker left doesn't look busy for long.
override_scheduled_task("isik.tasks.sweep", every=timedelta(minutes=15))
# Runs are kept for good until staff turn this on and give tasks a time to keep them for.
override_scheduled_task(
    "isik.tasks.clean_up", crontab="45 3 * * *", paused=True, staff_may=HOUSEKEEPING, on_restart=KEPT
)
# Each minute: a webhook whose handling failed is tried again on its backoff, and one a dead worker held comes back.
# isik gives it no schedule of its own.
override_scheduled_task("isik.inbound.work", every=timedelta(minutes=1))
