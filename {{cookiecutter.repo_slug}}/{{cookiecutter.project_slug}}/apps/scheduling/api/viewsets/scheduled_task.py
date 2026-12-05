from isik.django.apps.scheduling import drf

from apps.scheduling.api.permissions.may_manage_scheduled_tasks import MayManageScheduledTasks


class ScheduledTaskViewSet(drf.ScheduledTaskViewSet):
    """Staff see the tasks; holders of `scheduling:manage:scheduled_task` act as each declaration allows."""

    endpoint = "scheduled-tasks"
    permission_classes = [MayManageScheduledTasks]
    # A declared name's characters only: anything else is no task, answered 404 before it reaches the database.
    lookup_value_regex = r"[\w.-]+"
