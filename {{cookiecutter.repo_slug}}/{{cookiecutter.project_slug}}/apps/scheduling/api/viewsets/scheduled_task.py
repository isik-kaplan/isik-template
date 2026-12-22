from isik.django.apps.scheduling import drf
from isik.django.drf.viewsets import HistoryMixin

from apps.scheduling.api.permissions.may_manage_scheduled_tasks import MayManageScheduledTasks
from apps.scheduling.api.serializers.scheduled_task_change import ScheduledTaskChangeSerializer


class ScheduledTaskViewSet(HistoryMixin, drf.ScheduledTaskViewSet):
    """Staff see the tasks and every pause and resume; holders of `scheduling:manage:scheduled_task` act as each
    declaration allows."""

    endpoint = "scheduled-tasks"
    permission_classes = [MayManageScheduledTasks]
    # A declared name's characters only: anything else is no task, answered 404 before it reaches the database.
    lookup_value_regex = r"[\w.-]+"

    @classmethod
    def history_source_serializer(cls):
        return ScheduledTaskChangeSerializer
