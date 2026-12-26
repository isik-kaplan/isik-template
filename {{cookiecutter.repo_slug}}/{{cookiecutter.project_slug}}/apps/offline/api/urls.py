from rest_framework.routers import SimpleRouter

from apps.offline.api.viewsets.sync import SyncViewSet


app_name = "offline"

# No trailing slash: the paths are the protocol's.
router = SimpleRouter(trailing_slash=False)
router.register("sync", SyncViewSet, basename=SyncViewSet.endpoint)

urlpatterns = router.urls
