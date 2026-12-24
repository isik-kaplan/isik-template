from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.exports.api.permissions.may_export_for_people import MayExportForPeople
{%- if cookiecutter.impersonation != "excluded" %}
from apps.exports.api.permissions.themselves_alone import ThemselvesAlone
{%- endif %}
from apps.exports.api.serializers.data_export import DataExportSerializer
from apps.exports.api.serializers.person_data_export import PersonDataExportSerializer
from apps.exports.asking import ask, next_at, refuse_if_not_now
from apps.exports.models import DataExport
from apps.users.models.user import User


class PersonDataExportViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Staff having a copy of somebody's data prepared for them. It is the person's alone to download."""

    endpoint = "users-data-export"
    permission_classes = [MayExportForPeople{% if cookiecutter.impersonation != "excluded" %}, ThemselvesAlone{% endif %}]
    serializer_class = PersonDataExportSerializer
    queryset = User.objects.all()
    reauthentication_acts = {"ask": None}
    idempotency_no_replay_actions = {
        "ask": NoReplay(reason="one is being prepared by then, which a retry is told"),
    }
    precondition_exempt_actions = {
        "ask": NoPrecondition(reason="it only reads their account, so no change made to it since is lost"),
    }

    def refuse_before_proving(self, request):
        person = self.get_object()
        if person.pk == request.user.pk:
            return _("You download your own data from your profile.")
        if not person.is_active:
            return _("A deactivated account can't sign in to download it.")
        return refuse_if_not_now(person, by_staff=True)

    @extend_schema(responses=PersonDataExportSerializer)
    @action(detail=True, methods=["get"], url_path="data-export")
    def standing(self, request, pk=None):
        """How this person's last export stands, and when staff may ask for the next."""
        person = self.get_object()
        latest = DataExport.objects.filter(user=person).order_by("-created_at").first()
        return Response(PersonDataExportSerializer({"latest": latest, "next_at": next_at(person, by_staff=True)}).data)

    @extend_schema(request=None, responses={status.HTTP_202_ACCEPTED: DataExportSerializer})
    @standing.mapping.post
    def ask(self, request, pk=None):
        """Starts preparing a copy of this person's data, for them: they are told at their own address when it is
        ready. Refused with a 409 while one is being prepared, or before `retry_at`."""
        export = ask(self.get_object(), staff=request.user)
        return Response(DataExportSerializer(export).data, status=status.HTTP_202_ACCEPTED)
