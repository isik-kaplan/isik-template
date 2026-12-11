from django.db.models import Count, Sum
from drf_spectacular.utils import extend_schema
from isik.django.apps.attachments.libraries import libraries
from rest_framework import viewsets
from rest_framework.response import Response

from apps.attachments.api.attachments_switch import WhileAttachmentsAreOn
from apps.attachments.api.permissions.may_manage_attachments import MayManageAttachments
from apps.attachments.api.serializers.attachment_library import AttachmentLibrarySerializer
from apps.attachments.models.attachment_membership import AttachmentMembership


class AttachmentLibraryViewSet(WhileAttachmentsAreOn, viewsets.ViewSet):
    """The declared attachment libraries, for staff: read-only, since libraries are declared in code."""

    endpoint = "attachment-libraries"
    permission_classes = [MayManageAttachments]

    @extend_schema(responses=AttachmentLibrarySerializer(many=True))
    def list(self, request):
        held = {
            row["library"]: row
            for row in AttachmentMembership.objects.values("library").annotate(
                files=Count("attachment"), size=Sum("attachment__size")
            )
        }
        rows = [
            {
                "key": library.key,
                "label": str(library.label or library.key),
                "add_permission": library.add_permission,
                "content_types": list(library.content_types) if library.content_types is not None else None,
                "max_size": library.max_size,
                "sweep_after": int(library.sweep_after.total_seconds()) if library.sweep_after is not None else None,
                "files": held.get(library.key, {}).get("files", 0),
                "size": held.get(library.key, {}).get("size") or 0,
            }
            for library in sorted(libraries.values(), key=lambda each: each.key)
        ]
        return Response(AttachmentLibrarySerializer(rows, many=True).data)
