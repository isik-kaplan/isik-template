from apps.common.api.routers import AppRouter
from apps.tasks.api.viewsets.task import TaskViewSet
from apps.tasks.api.viewsets.task_run import TaskRunViewSet


app_name = "tasks"

router = AppRouter()
router.register("tasks", TaskViewSet, basename=TaskViewSet.endpoint)
router.register("task-runs", TaskRunViewSet, basename=TaskRunViewSet.endpoint)

urlpatterns = router.urls
