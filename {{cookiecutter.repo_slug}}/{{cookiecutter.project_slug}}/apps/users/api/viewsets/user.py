from django.db.models import Prefetch
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from isik.django.drf.permissions import guarding
from isik.django.drf.viewsets import HistoryMixin
{%- if cookiecutter.people_export != "excluded" %}
from isik.django.tabular_drf import TabularMixin
{%- endif %}
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.api.days import CountsSerializer, DaysSerializer, MonthSerializer, counted_by, days_of_month
from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet
from apps.users.activity import FILTERS, HAPPENED_AT, PARTS, AboutSerializer, about_columns
from apps.users.api.permissions.may_manage_users import MayManageUsers
{%- if cookiecutter.people_export != "excluded" %}
from apps.users.api.permissions.people_export_on import PeopleExportOn
{%- endif %}
from apps.users.api.serializers.managed_user import ManagedUserSerializer
from apps.users.api.serializers.permission_declaration import PermissionDeclarationSerializer
from apps.users.api.serializers.reauthentication_flow import ReauthenticationFlowSerializer
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.api.serializers.support_session import SupportSessionSerializer
{%- endif %}
from apps.users.api.serializers.user import UserSerializer
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.history_actor import SupportActorSerializer
{%- endif %}
from apps.users.models.user import User
from apps.users.models.user_label import UserLabel
from apps.users.people_filters import PEOPLE_FIELDS, PEOPLE_FILTERS
from apps.users.permissions import VOCABULARY
from apps.users.reauthentication.proof import ways_to_prove
from apps.users.refused_addresses import with_refusals


def _mark_partial(serializer):
    """Split out so mutation-equivalents.toml can name its mutants; they stop being equivalent once
    UserSerializer gains a required field."""
    serializer.partial = True


class UserViewSet({% if cookiecutter.people_export != "excluded" %}TabularMixin, {% endif %}ProvesWhoTheyAre, HistoryMixin, BaseModelViewSet):
    """The project's accounts. Staff and holders of `users:manage:user` see everybody's, others only their own;
    holders of `users:manage:user` change other people's, and everybody edits their own through `me`."""

    model = User
    endpoint = "users"
    serializer_class = ManagedUserSerializer
    # A hidden field whose changes still show in the history, as [None, None].
    history_shows_change_of = ["password"]
    history_also = PARTS
    extra_history_filters = FILTERS
    permission_classes = [
        IsAuthenticated,
        guarding(MayManageUsers, actions=["partial_update"]),
{%- if cookiecutter.people_export != "excluded" %}
        guarding(PeopleExportOn, actions=["columns", "preview"]),
{%- endif %}
    ]
    # No create or delete: accounts are made by signing up, and deleted by their own person alone.
    http_method_names = ["get", "patch", "head", "options"]
    filterset_fields = PEOPLE_FIELDS
    declared_filters = PEOPLE_FILTERS
{%- if cookiecutter.phone != "excluded" %}
    search_fields = ["username", "email", "first_name", "last_name", "phone"]
{%- else %}
    search_fields = ["username", "email", "first_name", "last_name"]
{%- endif %}
    ordering_fields = ["username", "email", "created_at", "last_login"]
    # The address, which everybody has; a handle is optional.
    ordering = ["email"]
    history_list_permission_classes = [IsAuthenticated]
    history_list_scoped_to_queryset = True
    # Not labels, which change nothing about what somebody may do.
    reauthentication_acts = {"partial_update": {"is_active", "is_staff", "is_superuser", "permissions", "groups"}}
    # Always in full: permissions and second_factor come from other tables, so a change to them leaves the row's
    # version as it was. The ETag still goes out, for If-Match.
    precondition_not_modified = False
{%- if cookiecutter.impersonation != "excluded" %}
    # Each row says which one it is about, and who from support made it, where somebody did.
    history_serializer_bases = (AboutSerializer, SupportActorSerializer)
{%- else %}
    history_serializer_bases = (AboutSerializer,)
{%- endif %}
    # An application holding `users:manage:user` for somebody who has it may read the accounts they can.
    token_actions = frozenset({"list", "retrieve"})
{%- if cookiecutter.people_export != "excluded" %}
    # What an export of them may hold, and its first rows (apps/users/people_export.py).
    table = "people"
    export_permission = "users:export:people"
    preview_most = 5
{%- endif %}
    # Read actions are the only ones that send the version as ETag.
    precondition_read_actions = ("retrieve", "me")

    def get_serializer_class(self):
        if self.action in ("me", "update_me"):
            return UserSerializer
        return super().get_serializer_class()

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "about_columns": about_columns(self)}

    def get_queryset(self):
        labellings = Prefetch("labellings", UserLabel.objects.select_related("label", "added_by"))
        queryset = super().get_queryset().prefetch_related("user_permissions", "groups", "labels", labellings)
        queryset = queryset.prefetch_related("emailaddress_set")
{%- if cookiecutter.legal_documents != "excluded" %}
        queryset = queryset.prefetch_related("acceptances__text__version__document")
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
        queryset = queryset.select_related("photo")
{%- endif %}
        # Narrowed rather than refused, so somebody else's id is a 404, not a hint it exists.
        if not getattr(self.request.user, "may_see_every_account", False):
            return queryset.filter(pk=self.request.user.pk)
        return queryset

    def filter_queryset(self, queryset):
        # Here, where a request is: it reads the site settings, which the schema is made without.
        queryset = with_refusals(queryset)
        # The list alone: one person is found by their id, whatever else the address says.
        return super().filter_queryset(queryset) {% if cookiecutter.people_export != "excluded" %}if self.action in ("list", "preview"){% else %}if self.action == "list"{% endif %} else queryset

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def me(self, request):
        return Response(self.get_serializer(self._own_row()).data)

    def _own_row(self):
        """Through get_object(), so reading sends the version and writing checks If-Match against it."""
        self.kwargs[self.lookup_url_kwarg or self.lookup_field] = self.request.user.pk
        return self.get_object()

    # Routed by method, not branched on `request.method`, which would send a GET down the write path.
    @me.mapping.patch
    def update_me(self, request):
        """The signed-in person changes their own name or language."""
        serializer = self.get_serializer(self._own_row(), data=request.data)
        _mark_partial(serializer)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)

    def _whole_history(self):
        return self.scope_history(self.get_history_queryset(self.get_object()))

    @extend_schema(
        responses=CountsSerializer,
        parameters=[
            OpenApiParameter(name, OpenApiTypes.DATE, description=each.extra["help_text"])
            for name, each in FILTERS.items()
        ],
    )
    @action(detail=True, methods=["get"], url_path="history/counts", pagination_class=None)
    def history_counts(self, request, *args, **kwargs):
        """How many things happened to each part of the account in the days asked for."""
        whole = self._whole_history()
        asked = self.history_filterset_class(request.query_params, queryset=whole).qs
        found = {**dict.fromkeys(counted_by(whole, "pgh_model"), 0), **counted_by(asked, "pgh_model")}
        counts = {part: found[label] for part, label in self.history_stream_labels().items() if label in found}
        return Response({"total": sum(counts.values()), "counts": counts})

    @extend_schema(responses=DaysSerializer, parameters=[MonthSerializer])
    @action(detail=True, methods=["get"], url_path="history/days", pagination_class=None)
    def history_days(self, request, *args, **kwargs):
        """The days of a month on which something happened to the account."""
        return Response(DaysSerializer(days_of_month(self._whole_history(), HAPPENED_AT, request.query_params)).data)

    @extend_schema(responses=ReauthenticationFlowSerializer(many=True))
    @action(
        detail=False,
        methods=["get"],
        url_path="me/reauthentication",
        permission_classes=[IsAuthenticated],
        pagination_class=None,
    )
    def reauthentication(self, request):
        """How the signed-in person can prove it is them, for the page an act sends them to."""
        return Response(ReauthenticationFlowSerializer(ways_to_prove(request), many=True).data)

    @extend_schema(responses=PermissionDeclarationSerializer(many=True))
    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated], pagination_class=None)
    def permissions(self, request):
        """Every permission there is to grant, with what it lets somebody do."""
        declarations = sorted(VOCABULARY.by_name.values())
        return Response(PermissionDeclarationSerializer(declarations, many=True).data)
{%- if cookiecutter.impersonation != "excluded" %}

    @extend_schema(responses=SupportSessionSerializer(many=True))
    @action(
        detail=False,
        methods=["get"],
        url_path="me/support-sessions",
        permission_classes=[IsAuthenticated],
        pagination_class=None,
    )
    def support_sessions(self, request):
        """Every time support signed in as the signed-in person, newest first."""
        return Response(SupportSessionSerializer(request.user.support_sessions.all(), many=True).data)
{%- endif %}
