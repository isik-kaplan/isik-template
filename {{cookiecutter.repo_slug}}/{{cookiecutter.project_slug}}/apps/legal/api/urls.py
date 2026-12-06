from apps.common.api.routers import AppRouter
from apps.legal.api.viewsets.attachment import AttachmentViewSet
from apps.legal.api.viewsets.current_legal_document import CurrentLegalDocumentViewSet
from apps.legal.api.viewsets.legal_document_text import LegalDocumentTextViewSet
from apps.legal.api.viewsets.legal_document_version import LegalDocumentVersionViewSet


app_name = "legal"

router = AppRouter()
for viewset in (CurrentLegalDocumentViewSet, LegalDocumentVersionViewSet, LegalDocumentTextViewSet, AttachmentViewSet):
    router.register(viewset.endpoint, viewset, basename=viewset.endpoint)

urlpatterns = router.urls
