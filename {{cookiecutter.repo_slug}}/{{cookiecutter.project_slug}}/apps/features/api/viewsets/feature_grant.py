from django.contrib.auth import get_user_model
from django.db.models import Count
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from isik.django.apps.features import declarations
from isik.django.apps.features.bases import GrantStatus
from isik.django.apps.features.operations import GrantRefused, grant, revoke
from isik.django.drf.error_handling import refusal
from isik.django.drf.viewsets import NoPrecondition
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet
from apps.features.api.permissions.may_grant_features import MayGrantFeatures
from apps.features.api.serializers.declared_feature import DeclaredFeatureSerializer
from apps.features.api.serializers.feature_grant import FeatureGrantSerializer
from apps.features.api.serializers.grant_request import GrantRequestSerializer
from apps.features.models import FeatureGrant


class FeatureGrantViewSet(ProvesWhoTheyAre, BaseModelViewSet):
    """Everybody's feature grants, for staff: read by staff, granted and revoked by holders of
    `features:grant:feature`. A grant made here comes from the "staff" source; revoking ends that grant's source."""

    model = FeatureGrant
    endpoint = "feature-grants"
    serializer_class = FeatureGrantSerializer
    permission_classes = [MayGrantFeatures]
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = {"holder": ["exact"], "feature__name": ["exact"], "status": ["exact"]}
    ordering_fields = ["created_at", "expires_at"]
    ordering = ["-created_at"]
    reauthentication_acts = {"create": None, "destroy": None}
    # A grant only ever changes by being revoked, so there's no other version to lose.
    precondition_exempt_actions = {
        "destroy": NoPrecondition(reason="revoking takes a feature away, whatever changed on the grant since"),
    }

    def get_queryset(self):
        return super().get_queryset().select_related("feature", "holder")

    @extend_schema(request=GrantRequestSerializer, responses={201: FeatureGrantSerializer})
    def create(self, request, *args, **kwargs):
        asked = GrantRequestSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        holder = get_object_or_404(get_user_model(), pk=asked.validated_data["holder"])
        try:
            grant(
                holder,
                asked.validated_data["feature"],
                source="staff",
                reference=asked.validated_data["reference"],
                expires_at=asked.validated_data.get("expires_at"),
            )
        except GrantRefused as refused:
            raise refusal(str(refused), code="grant_refused", status=400) from refused
        made = self.get_queryset().filter(holder=holder).latest("created_at")
        return Response(FeatureGrantSerializer(made).data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        made = self.get_object()
        if made.status == GrantStatus.ACTIVE:
            revoke(made.holder, made.feature.name, source=made.source, reference=made.reference)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(responses=DeclaredFeatureSerializer(many=True))
    @action(detail=False, methods=["get"], pagination_class=None)
    def declared(self, request):
        """Every feature the project declares, with how many people hold it through a grant in force."""
        counts = dict(
            FeatureGrant.objects.filter(status=GrantStatus.ACTIVE)
            .values_list("feature__name")
            .annotate(count=Count("holder", distinct=True))
            .values_list("feature__name", "count")
        )
        shown = [
            {
                "name": str(name),
                "label": str(name.label or name),
                "description": str(name.description or ""),
                "holders": counts.get(str(name), 0),
            }
            for name in declarations.features.values()
        ]
        return Response(DeclaredFeatureSerializer(shown, many=True).data)
