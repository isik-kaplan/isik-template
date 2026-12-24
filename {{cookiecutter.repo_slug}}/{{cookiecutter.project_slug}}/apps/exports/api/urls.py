from apps.common.api.routers import AppRouter
from apps.exports.api.viewsets.data_export import DataExportViewSet
from apps.exports.api.viewsets.person_data_export import PersonDataExportViewSet


app_name = "exports"

router = AppRouter()
# Ahead of users/<id>/data-export/, which "me" would match too.
router.register("users/me", DataExportViewSet, basename=DataExportViewSet.endpoint)
router.register("users", PersonDataExportViewSet, basename=PersonDataExportViewSet.endpoint)

urlpatterns = router.urls
