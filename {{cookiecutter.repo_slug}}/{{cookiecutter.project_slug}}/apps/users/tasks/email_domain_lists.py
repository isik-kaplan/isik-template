from celery import shared_task
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.logging import EMAIL_DOMAIN_LIST_UNREADABLE, log
from apps.users.models.email_domain_list import EmailDomainList
from apps.users.temporary_emails import refresh

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


@shared_task(name="refresh_email_domain_lists", base=OnCommitTask)
def refresh_email_domain_lists():
    """A task per list, so a slow link holds up no other."""
    links = list(EmailDomainList.objects.exclude(url="").values_list("pk", flat=True))
    for pk in links:
        refresh_email_domain_list.delay(str(pk))
    return len(links) or NOTHING_DONE


@shared_task(name="refresh_email_domain_list", base=OnCommitTask)
def refresh_email_domain_list(pk):
    found = EmailDomainList.objects.exclude(url="").filter(pk=pk).first()
    if found is not None and not refresh(found):
        log(EMAIL_DOMAIN_LIST_UNREADABLE, list=pk)
