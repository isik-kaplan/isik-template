from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from isik.django.apps.exports.exporting import may_download
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.permissions import guarding
from isik.django.drf.viewsets import PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.files import serve_file
from apps.common.logging import DATA_EXPORT_DOWNLOADED, audit
from apps.exports.api.permissions.data_export_on import DataExportOn
{%- if cookiecutter.impersonation != "excluded" %}
from apps.exports.api.permissions.themselves_alone import ThemselvesAlone
{%- endif %}
from apps.exports.api.serializers.data_export import DataExportSerializer
from apps.exports.api.serializers.own_data_exports import OwnDataExportsSerializer
from apps.exports.asking import ask, next_at, refuse_if_not_now, shown_to
from apps.exports.models import DataExport
from apps.users.site_decides import data_export, data_export_keep_days


# Exact, so what is no id finds no address, rather than failing in the lookup.
UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
EXPORT_ID = OpenApiParameter("export_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="The export.")


class DataExportViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """The signed-in person's own data: asking for a copy, and downloading it. No token does either: a copy holds more
    than any scope gives."""

    endpoint = "data-export"
    permission_classes = [
        IsAuthenticated,
{%- if cookiecutter.impersonation != "excluded" %}
        ThemselvesAlone,
{%- endif %}
        guarding(DataExportOn, actions=["ask"], message=DataExportOn.message),
    ]
    serializer_class = OwnDataExportsSerializer
    # Only drf-spectacular reads it, for the model: every action acts on the signed-in person.
    queryset = DataExport.objects.none()
    reauthentication_acts = {"ask": None}
    idempotency_no_replay_actions = {
        "ask": NoReplay(reason="one is being prepared by then, which a retry is told"),
    }

    def refuse_before_proving(self, request):
        refuse_if_not_now(request.user, by_staff=False)

    @extend_schema(responses=OwnDataExportsSerializer)
    @action(detail=False, methods=["get"], url_path="data-export")
    def standing(self, request):
        """The person's exports, and when they may ask for the next."""
        described = {
            "enabled": data_export(),
            "keep_days": data_export_keep_days(),
            "next_at": next_at(request.user, by_staff=False),
            "exports": shown_to(request.user),
        }
        return Response(OwnDataExportsSerializer(described).data)

    @extend_schema(request=None, responses={status.HTTP_202_ACCEPTED: DataExportSerializer})
    @standing.mapping.post
    def ask(self, request):
        """Starts preparing a copy of the person's data. They are told when it is ready. Refused with a 409 while one
        is being prepared, or before `retry_at`."""
        return Response(DataExportSerializer(ask(request.user)).data, status=status.HTTP_202_ACCEPTED)

    @extend_schema(parameters=[EXPORT_ID], responses={(200, "application/zip"): OpenApiTypes.BINARY})
    @action(detail=False, methods=["get"], url_path=rf"data-export/(?P<export_id>{UUID})/download")
    def download(self, request, export_id=None):
        """The copy, as a zip. Only the person's own: anybody else's isn't there."""
        export = get_object_or_404(shown_to(request.user), pk=export_id)
        if not may_download(request.user, export):
            raise NotFound()
        audit(DATA_EXPORT_DOWNLOADED, user=str(request.user.pk))
        response = serve_file(
            export.file.name, as_attachment=True, filename=f"export-{export.ready_at.date().isoformat()}.zip"
        )
        response["Cache-Control"] = "private, no-store"
        return response
