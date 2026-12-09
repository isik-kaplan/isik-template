from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as InvalidValue
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from isik.django.apps.common.forcing import ForceRefused
from isik.django.apps.features import declarations
from isik.django.apps.features.operations import SettingRefused, force_setting, release_setting
from isik.django.apps.features.resolution import resolved
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.error_handling import refusal
from isik.django.drf.viewsets import BaseViewSet
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.features.api.permissions.may_grant_features import MayGrantFeatures
from apps.features.api.serializers.feature_setting import FeatureSettingSerializer
from apps.features.api.serializers.force_request import ForceRequestSerializer
from apps.features.api.serializers.release_request import ReleaseRequestSerializer


HOLDER = OpenApiParameter("holder", str, required=True, description="The account whose settings to read.")


class FeatureSettingViewSet(IdempotencyMixin, ProvesWhoTheyAre, BaseViewSet):
    """Somebody's settings, for staff: read by staff; forced and released by holders of `features:grant:feature`,
    from the "staff" source, whose reason the person is shown."""

    endpoint = "feature-settings"
    # A person has a handful of settings: one list, never pages.
    pagination_class = None
    # Only the schema generator reads it: the settings are computed per person, not rows of a model.
    queryset = get_user_model().objects.none()
    permission_classes = [MayGrantFeatures]
    reauthentication_acts = {"force": None, "release": None}
    # The answer is the person's settings as they stand, read afresh, not a row of this view's own.
    idempotency_no_replay_actions = {
        "force": NoReplay(reason="forcing the same value again leaves the settings as they are"),
        "release": NoReplay(reason="releasing again finds nothing forced and leaves the settings as they are"),
    }

    def _holder(self, value):
        if not value:
            raise ValidationError({"holder": ["Name the account."]})
        try:
            return get_object_or_404(get_user_model(), pk=value)
        # Not a UUID at all: the lookup refuses it before asking the database.
        except InvalidValue as invalid:
            raise ValidationError({"holder": ["Not an account's id."]}) from invalid

    @extend_schema(parameters=[HOLDER], responses=FeatureSettingSerializer(many=True))
    def list(self, request):
        return Response(self._shown(self._holder(request.query_params.get("holder"))))

    @extend_schema(request=ForceRequestSerializer, responses=FeatureSettingSerializer(many=True))
    @action(detail=False, methods=["post"])
    def force(self, request):
        asked = ForceRequestSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        holder = self._holder(asked.validated_data["holder"])
        try:
            force_setting(
                holder,
                asked.validated_data["name"],
                asked.validated_data["value"],
                source="staff",
                reason=asked.validated_data["reason"],
            )
        except (ForceRefused, SettingRefused) as refused:
            raise refusal(str(refused), code="force_refused", status=400) from refused
        return Response(self._shown(holder))

    @extend_schema(request=ReleaseRequestSerializer, responses=FeatureSettingSerializer(many=True))
    @action(detail=False, methods=["post"])
    def release(self, request):
        asked = ReleaseRequestSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        holder = self._holder(asked.validated_data["holder"])
        try:
            release_setting(holder, asked.validated_data["name"])
        except ForceRefused as refused:
            raise refusal(str(refused), code="release_refused", status=400) from refused
        return Response(self._shown(holder))

    @staticmethod
    def _shown(holder):
        """Every declared setting of `holder`, as it stands."""
        rows = []
        for setting in declarations.settings.values():
            effective = resolved(holder, setting)
            rows.append(
                {
                    "name": setting.name,
                    "label": str(setting.label or setting.name),
                    "description": str(setting.description or ""),
                    "value": effective.value,
                    "origin": effective.origin,
                    "source": effective.source,
                    "reason": effective.reason,
                }
            )
        return FeatureSettingSerializer(rows, many=True).data
