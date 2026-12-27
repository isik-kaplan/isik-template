from django.utils.translation import gettext_lazy as _
from isik.django.apps.tasks import bases


class TaskRun(bases.AbstractTaskRun):
    class Meta(bases.AbstractTaskRun.Meta):
        db_table = "task_run"
        verbose_name = _("task run")
        verbose_name_plural = _("task runs")
