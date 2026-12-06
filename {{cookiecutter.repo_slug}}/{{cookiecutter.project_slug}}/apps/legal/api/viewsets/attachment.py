from django.contrib.contenttypes.models import ContentType
from django.db.models import CharField
from django.db.models.functions import Cast
from isik.django.apps.attachments.files import store_attachment
from isik.django.apps.documents.choices import Status
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoIdempotencyKey
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import NotFound
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from apps.common.files import serve_file
from apps.common.models.attachment import Attachment
from apps.common.models.attachment_use import AttachmentUse
from apps.legal.api.permissions.may_manage_documents import MayManageDocuments
from apps.legal.api.serializers.attachment import AttachmentSerializer
from apps.legal.models.legal_document_text import LegalDocumentText


class AttachmentViewSet(IdempotencyMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    """The images documents show. One a published text shows is anyone's to see; a draft's, staff's alone."""

    endpoint = "attachments"
    queryset = Attachment.objects.all()
    serializer_class = AttachmentSerializer
    parser_classes = [MultiPartParser]
    idempotency_exempt_actions = {
        "create": NoIdempotencyKey(reason="the same bytes are stored once, so a resend answers the same image")
    }

    def get_permissions(self):
        # Reading is decided per attachment below, by what shows it.
        return [] if self.action == "retrieve" else [MayManageDocuments()]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        file = serializer.validated_data["file"]
        # ImageField has set its content type from what Pillow read, not what the upload claimed.
        attachment = store_attachment(file)
        return Response(self.get_serializer(attachment).data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, pk=None):
        attachment = Attachment.objects.filter(pk=pk).first()
        if attachment is None or not (self._published(attachment) or self._may_read_drafts(request)):
            raise NotFound()
        return serve_file(attachment.file.name)

    def _published(self, attachment):
        # A use names its holder by its key as text.
        published = (
            LegalDocumentText.objects.filter(version__status=Status.PUBLISHED)
            .annotate(holder=Cast("pk", output_field=CharField()))
            .values("holder")
        )
        return AttachmentUse.objects.filter(
            attachment=attachment,
            holder_type=ContentType.objects.get_for_model(LegalDocumentText),
            holder_id__in=published,
        ).exists()

    def _may_read_drafts(self, request):
        return MayManageDocuments().has_permission(request, self)
