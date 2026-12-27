from celery import shared_task
from isik.django.apps.attachments.files import sweep_unused_attachments
from isik.django.apps.tasks.declarations import NOTHING_DONE

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


@shared_task(name="sweep_unused_attachments", base=OnCommitTask)
def sweep_attachments():
    """Images nothing shows any more, once their libraries let them go (apps/attachments/libraries.py says how soon)."""
    return sweep_unused_attachments() or NOTHING_DONE
