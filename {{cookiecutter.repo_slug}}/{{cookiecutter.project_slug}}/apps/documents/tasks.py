from datetime import timedelta

from celery import shared_task
from isik.django.apps.attachments.files import sweep_unused_attachments

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


# Long enough that an image put into a draft and not yet saved is still there when the draft is.
UNUSED_FOR = timedelta(days=1)


@shared_task(name="sweep_unused_attachments", base=OnCommitTask)
def sweep_attachments():
    """Images no document shows any more, uploaded and then dropped from a draft: nothing else deletes them."""
    sweep_unused_attachments(UNUSED_FOR)
