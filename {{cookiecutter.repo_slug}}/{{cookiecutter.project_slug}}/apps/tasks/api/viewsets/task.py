from isik.django.apps.tasks import drf


class TaskViewSet(drf.TaskViewSet):
    """What runs in the background. Holders of `tasks:view:task_run` see every task, whoever may start one sees that
    one, and `tasks:manage:task` chooses which runs and files are kept."""

    endpoint = "tasks"
    # A Celery name's characters only: anything else is no task, answered 404 before it reaches the database.
    lookup_value_regex = r"[\w.-]+"
