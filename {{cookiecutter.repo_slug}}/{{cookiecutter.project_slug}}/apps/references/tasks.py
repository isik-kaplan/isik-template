from celery import shared_task
from isik.django.apps.references.uses import reference_use_drift

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


@shared_task(name="repair_reference_uses", base=OnCommitTask)
def repair_reference_uses():
    """What each text names, written again where it is wrong, and any action of a reference that failed run again."""
    reference_use_drift(repair=True)
