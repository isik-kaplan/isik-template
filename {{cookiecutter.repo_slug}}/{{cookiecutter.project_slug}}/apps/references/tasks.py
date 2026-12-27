from celery import shared_task
from isik.django.apps.references.uses import reference_use_drift
from isik.django.apps.tasks.declarations import NOTHING_DONE

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


@shared_task(name="repair_reference_uses", base=OnCommitTask)
def repair_reference_uses():
    """What each text names, written again where it is wrong, and any action of a reference that failed run again."""
    return len(reference_use_drift(repair=True)) or NOTHING_DONE
