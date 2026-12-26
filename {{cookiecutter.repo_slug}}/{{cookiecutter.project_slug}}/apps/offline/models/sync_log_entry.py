from django.utils.translation import gettext_lazy as _
from isik.django.apps.sync.bases import AbstractSyncLogEntry


class SyncLogEntry(AbstractSyncLogEntry):
    class Meta(AbstractSyncLogEntry.Meta):
        db_table = "offline_sync_log_entry"
        verbose_name = _("sync log entry")
        verbose_name_plural = _("sync log entries")
