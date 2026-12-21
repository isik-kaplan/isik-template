from apps.common.api.routers import AppRouter
from apps.core.api.viewsets.release_notes import ReleaseNotesViewSet


app_name = "core"

router = AppRouter()
router.register("release-notes", ReleaseNotesViewSet, basename=ReleaseNotesViewSet.endpoint)

urlpatterns = router.urls
