from apps.attachments.api.viewsets.attachment import AttachmentViewSet
from apps.attachments.api.viewsets.attachment_library import AttachmentLibraryViewSet
from apps.common.api.routers import AppRouter


app_name = "attachments"

router = AppRouter()
for viewset in (AttachmentViewSet, AttachmentLibraryViewSet):
    router.register(viewset.endpoint, viewset, basename=viewset.endpoint)

urlpatterns = router.urls
