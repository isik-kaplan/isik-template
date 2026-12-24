from django.db.models import Max
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoReplay
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import viewsets
from rest_framework.response import Response

from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.logging import AGE_ASKED_OF_PEOPLE, audit
from apps.users.age import existing_people, without_an_answer
from apps.users.api.permissions.may_manage_site_settings import MayManageSiteSettings
from apps.users.api.serializers.age_asking import AgeAskingSerializer
from apps.users.models.user import User
from apps.users.site_decides import minimum_age


# Routed by hand (users/api/urls.py), as the site settings are: there is one of it, with no id.
class AgeAskingViewSet(ProvesWhoTheyAre, IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """Asking people who already have an account for their birth date. Setting or raising the age asks none of them:
    staff see how many there are here, and pick the day."""

    endpoint = "age-asking"
    permission_classes = [MayManageSiteSettings]
    serializer_class = AgeAskingSerializer
    # Only drf-spectacular reads it, for the model.
    queryset = User.objects.none()
    reauthentication_acts = {"ask": None}
    idempotency_no_replay_actions = {
        "ask": NoReplay(reason="asking again sets the same day on the same accounts, so a repeat changes nothing")
    }
    precondition_exempt_actions = {
        "ask": NoPrecondition(reason="it sets one day on everybody's account, which no one version covers")
    }

    def _now(self):
        limit, today = minimum_age(), timezone.localdate()
        if not limit:
            return {"minimum_age": 0, "people": 0, "day": None}
        return {
            "minimum_age": limit,
            "people": without_an_answer(limit, today).count(),
            "day": existing_people(limit, today).aggregate(day=Max("age_asked_from"))["day"],
        }

    @extend_schema(responses=AgeAskingSerializer)
    def current(self, request):
        return Response(AgeAskingSerializer(self._now()).data)

    @extend_schema(request=AgeAskingSerializer, responses=AgeAskingSerializer)
    def ask(self, request):
        """From `day` on, or not anymore with null. Nobody new is added later: staff ask again."""
        asked = AgeAskingSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        day, limit = asked.validated_data["day"], minimum_age()
        if limit:
            people = existing_people(limit, timezone.localdate()).update(age_asked_from=day)
            audit(AGE_ASKED_OF_PEOPLE, staff=str(request.user.pk), day=day and day.isoformat(), people=people)
        return Response(AgeAskingSerializer(self._now()).data)
