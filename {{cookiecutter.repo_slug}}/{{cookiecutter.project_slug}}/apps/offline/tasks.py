from celery import shared_task
from isik.django.apps.sync.log import prune_sync_log


@shared_task(name="prune_sync_log")
def prune_old_changes():
    return prune_sync_log()
