from apps.common.api.routers import AppRouter
from apps.documents.api.viewsets.current_document import CurrentDocumentViewSet
from apps.documents.api.viewsets.document_agreement import DocumentAgreementViewSet
from apps.documents.api.viewsets.document_text import DocumentTextViewSet
from apps.documents.api.viewsets.document_version import DocumentVersionViewSet


app_name = "documents"

router = AppRouter()
for viewset in (CurrentDocumentViewSet, DocumentVersionViewSet, DocumentTextViewSet, DocumentAgreementViewSet):
    router.register(viewset.endpoint, viewset, basename=viewset.endpoint)

urlpatterns = router.urls
