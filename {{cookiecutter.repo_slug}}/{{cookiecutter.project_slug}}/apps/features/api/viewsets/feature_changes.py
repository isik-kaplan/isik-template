from django.db import transaction
from drf_spectacular.utils import OpenApiParameter, extend_schema
from isik.django.apps.features import declarations
from isik.django.apps.features.effects import effects
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.viewsets import BaseViewSet
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.features.api.permissions.may_grant_features import MayGrantFeatures
from apps.features.api.serializers.feature_change_request import FeatureChangeRequestSerializer
from apps.features.api.serializers.feature_changes import FeatureChangesSerializer
from apps.features.effect_kinds import kind_of
from apps.features.models import Feature


FEATURE = OpenApiParameter("feature", str, description="A declared feature; left out, the baseline.")


class FeatureChangesViewSet(IdempotencyMixin, ProvesWhoTheyAre, BaseViewSet):
    """What each feature changes - its effects' rows, and whether it is offered - for staff: read by staff, changed by
    holders of `features:grant:feature`. A change reaches everybody holding the feature at once."""

    endpoint = "feature-changes"
    pagination_class = None
    # Only the schema generator reads it: an answer is every effect's row for one feature.
    queryset = Feature.objects.none()
    permission_classes = [MayGrantFeatures]
    # Its list answers one feature's rows, an object rather than a page.
    schema_single_actions = ("list",)
    reauthentication_acts = {"change": None}
    # The answer is the rows as they stand, read afresh, not a row of this view's own.
    idempotency_no_replay_actions = {
        "change": NoReplay(reason="saving the same values again leaves the rows as they are"),
    }

    @extend_schema(parameters=[FEATURE], responses=FeatureChangesSerializer)
    def list(self, request):
        asked = FeatureChangeRequestSerializer(data={"feature": request.query_params.get("feature") or None})
        asked.is_valid(raise_exception=True)
        return Response(self._shown(asked.validated_data["feature"]))

    @extend_schema(request=FeatureChangeRequestSerializer, responses=FeatureChangesSerializer)
    @action(detail=False, methods=["post"])
    def change(self, request):
        asked = FeatureChangeRequestSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        name = asked.validated_data["feature"]
        with transaction.atomic():
            # Locked, so two saves of one feature's rows go one after the other.
            feature = None if name is None else Feature.objects.select_for_update().get(name=name)
            if "offered" in asked.validated_data:
                feature.offered = asked.validated_data["offered"]
                feature.save(update_fields=["offered"])
            for key, values in asked.validated_data.get("effects", {}).items():
                model = effects[key]
                row = model.row_of(feature) or model(feature=feature)
                for column, value in values.items():
                    setattr(row, column, value)
                # A row that sets nothing changes nothing: gone rather than kept empty.
                if row.sets():
                    row.save()
                elif not row._state.adding:
                    row.delete()
        return Response(self._shown(name))

    @staticmethod
    def _shown(name):
        declared = None if name is None else declarations.features[name]
        row = None if name is None else Feature.objects.get(name=name)
        return FeatureChangesSerializer(
            {
                "feature": name,
                "offered": None if row is None else row.offered,
                "adds": bool(declared and declared.adds),
                "effects": [
                    {
                        "key": key,
                        "label": str(model._meta.verbose_name),
                        "columns": [
                            {
                                "name": field.name,
                                "label": str(field.verbose_name),
                                "kind": kind_of(field),
                                "combine": field.combine.value,
                                "baseline": field.baseline,
                            }
                            for field in model.effect_fields()
                        ],
                        "sets": model.for_feature(name),
                    }
                    for key, model in sorted(effects.items())
                ],
            }
        ).data
