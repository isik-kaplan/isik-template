from apps.common.api.routers import AppRouter
from apps.references.api.viewsets.reference import ReferenceViewSet


app_name = "references"

router = AppRouter()
router.register(ReferenceViewSet.endpoint, ReferenceViewSet, basename=ReferenceViewSet.endpoint)

urlpatterns = router.urls
