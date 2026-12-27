from celery import shared_task
from isik.django.apps.sync.log import prune_sync_log
from isik.django.apps.tasks.declarations import NOTHING_DONE


@shared_task(name="prune_sync_log")
def prune_old_changes():
    return prune_sync_log() or NOTHING_DONE
