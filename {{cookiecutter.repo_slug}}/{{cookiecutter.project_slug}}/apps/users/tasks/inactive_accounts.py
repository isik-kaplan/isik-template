from datetime import timedelta

from celery import shared_task
from django.db import transaction
from django.utils import timezone
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.logging import INACTIVE_ACCOUNTS_SWEPT, log
from apps.notifications.kinds import INACTIVITY_WARNING
from apps.users.account_deletion import delete_for_inactivity
from apps.users.inactive_accounts import forget_warnings, to_delete, to_warn
from apps.users.models.user import User
from apps.users.site_decides import delete_inactive, inactive_warning_days

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


def _each(people, task):
    count = 0
    for pk in people.order_by("pk").values_list("pk", flat=True).iterator():
        task.delay(str(pk))
        count += 1
    return count


@shared_task(name="sweep_inactive_accounts", base=OnCommitTask)
def sweep_inactive_accounts():
    """A task per person, so thousands fit no single task's time limit and one that fails stops nobody else's."""
    if not delete_inactive():
        forget_warnings()
        return NOTHING_DONE
    today = timezone.localdate()
    deleting = _each(to_delete(today), delete_inactive_account)
    warning = _each(to_warn(today), warn_inactive_account)
    log(INACTIVE_ACCOUNTS_SWEPT, deleting=deleting, warning=warning)
    return {"deleting": deleting, "warning": warning} if deleting or warning else NOTHING_DONE


def _still(people, pk):
    return people.select_for_update(of=("self",)).filter(pk=pk).first() if delete_inactive() else None


@shared_task(name="warn_inactive_account", base=OnCommitTask)
def warn_inactive_account(pk):
    today = timezone.localdate()
    with transaction.atomic():
        person = _still(to_warn(today), pk)
        if person is None:
            return NOTHING_DONE
        # The full warning from today, however late it is.
        goes_on = today + timedelta(days=inactive_warning_days())
        notice = raise_notice(INACTIVITY_WARNING, snapshot={"user": str(person.pk), "date": goes_on.isoformat()})
        User.objects.filter(pk=person.pk).update(inactivity_warning=notice.pk)
    return None


@shared_task(name="delete_inactive_account", base=OnCommitTask)
def delete_inactive_account(pk):
    with transaction.atomic():
        person = _still(to_delete(timezone.localdate()), pk)
        if person is None:
            return NOTHING_DONE
        delete_for_inactivity(person)
    return None
