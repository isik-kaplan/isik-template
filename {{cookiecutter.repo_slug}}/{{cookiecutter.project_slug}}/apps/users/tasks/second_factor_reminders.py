from allauth.mfa.models import Authenticator
from celery import shared_task
from django.utils import timezone
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.logging import SECOND_FACTOR_REMINDED, log
from apps.notifications.kinds import SECOND_FACTOR_REMINDER
from apps.notifications.models import Notice
from apps.users.second_factor_requirement import FACTORS, covered, required_from

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


# The most urgent first: somebody first covered three days ahead hears "a week", never "covered" after it.
DUE = (("day", 1), ("week", 7), ("covered", None))


def due(days_left):
    return next(variant for variant, within in DUE if within is None or days_left <= within)


def reminded(start, variant):
    """Whom `variant`, or a more urgent one, already went to for this date: a moved date reminds afresh."""
    names = [name for name, _within in DUE]
    notices = Notice.objects.filter(
        kind__name=str(SECOND_FACTOR_REMINDER),
        variant__in=names[: names.index(variant) + 1],
        snapshot__date=start.isoformat(),
    )
    return set(notices.values_list("snapshot__user", flat=True))


@shared_task(name="remind_of_second_factor", base=OnCommitTask)
def remind_of_second_factor(today=None):
    """Once per stage per person: covered, a week before MFA__REQUIRED_FROM, and the day before."""
    start = required_from()
    today = timezone.localdate() if today is None else today
    if start is None or start <= today:
        return NOTHING_DONE
    variant = due((start - today).days)
    already = reminded(start, variant)
    having = Authenticator.objects.filter(type__in=FACTORS).values("user")
    people = covered().filter(is_active=True).exclude(pk__in=having)
    sent = 0
    for pk in people.order_by("pk").values_list("pk", flat=True).iterator():
        if str(pk) in already:
            continue
        raise_notice(SECOND_FACTOR_REMINDER, variant=variant, snapshot={"user": str(pk), "date": start.isoformat()})
        sent += 1
    log(SECOND_FACTOR_REMINDED, sent=sent)
    return sent or NOTHING_DONE
