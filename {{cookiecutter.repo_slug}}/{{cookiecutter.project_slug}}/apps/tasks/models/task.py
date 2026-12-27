from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events
from isik.django.apps.tasks import bases


# Its history says who changed which runs are kept, and for how long.
@track_events()
class Task(bases.AbstractTask):
    class Meta(bases.AbstractTask.Meta):
        db_table = "task"
        verbose_name = _("task")
        verbose_name_plural = _("tasks")
