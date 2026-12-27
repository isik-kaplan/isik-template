from celery import shared_task
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.logging import ONE_OFF_NOTICE_SENT, log
from apps.notifications.models import OneOffNotice
from apps.notifications.one_off import send_a_batch

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


# A minute's worth for each notice. Few enough that a sign-in code never waits long behind them in the queue.
AT_ONCE = 100


@shared_task(name="send_one_off_notices", base=OnCommitTask)
def send_one_off_notices():
    """The next batch of each one-off notice on its way. Each person's is then delivered, and retried, on its own."""
    sending = OneOffNotice.objects.filter(status=OneOffNotice.Status.SENDING).order_by("pk")
    batches = 0
    for pk in list(sending.values_list("pk", flat=True)):
        sent = send_a_batch(pk, AT_ONCE)
        if sent is not None:
            finished = sent.status == OneOffNotice.Status.SENT
            log(ONE_OFF_NOTICE_SENT, notice=str(pk), reached=sent.reached, finished=finished)
            batches += 1
    return batches or NOTHING_DONE
