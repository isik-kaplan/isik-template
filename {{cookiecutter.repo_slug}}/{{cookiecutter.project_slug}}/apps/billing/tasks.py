from celery import shared_task
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.billing import trials

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


@shared_task(name="remind_of_trials_ending", base=OnCommitTask)
def remind_of_trials_ending():
    return trials.remind() or NOTHING_DONE
