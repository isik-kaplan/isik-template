from datetime import timedelta

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from isik.django.apps.idempotency.drf import IdempotencyMixin, NoIdempotencyKey
from isik.django.drf.viewsets import NoPrecondition, PreconditionMixin
from rest_framework import viewsets
from rest_framework.decorators import action
{%- if cookiecutter.impersonation != "excluded" %}
from rest_framework.exceptions import PermissionDenied
{%- endif %}
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.users.account_deletion import delete_too_young
from apps.users.age import asks_the_store, is_exempt, remember_checked, requirement
from apps.users.api.serializers.age_answer import AgeAnswerSerializer
from apps.users.api.serializers.age_outcome import AgeOutcomeSerializer
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import REFUSED_CODE, REFUSED_MESSAGE, impersonator_pk
{%- endif %}
from apps.users.models.user import User
from apps.users.site_decides import minimum_age


# How long a new account is deleted on the store's word. Any older, and a phone lent to a child, or a stolen session,
# could cost somebody an account they have used for years.
NEW_FOR = timedelta(days=1)

# A key is kept as a row of the person's, which would outlive them and refuse the deletion.
REPEATABLE = NoIdempotencyKey(reason="it may delete who asked, and a repeat finds nothing left to answer")
UNVERSIONED = NoPrecondition(reason="it is about whether the account may exist, not what it says")


class AgeViewSet(IdempotencyMixin, PreconditionMixin, viewsets.GenericViewSet):
    """The signed-in person's age: their birth date when their account waits for it, and the app's store saying they
    are too young. Too young, the account is deleted at once and nothing is sent."""

    endpoint = "users-age"
    permission_classes = [IsAuthenticated]
    serializer_class = AgeAnswerSerializer
    # Only drf-spectacular reads it, for the model.
    queryset = User.objects.none()
    idempotency_exempt_actions = {"answer": REPEATABLE, "store": REPEATABLE}
    precondition_exempt_actions = {"answer": UNVERSIONED, "store": UNVERSIONED}

    def _person(self):
{%- if cookiecutter.impersonation != "excluded" %}
        if impersonator_pk(self.request) is not None:
            raise PermissionDenied(REFUSED_MESSAGE, code=REFUSED_CODE)
{%- endif %}
        return User.objects.select_for_update(of=("self",)).get(pk=self.request.user.pk)

    def _outcome(self, person, too_young):
        if too_young:
            delete_too_young(person)
            self.request._request.session.flush()
        return Response(AgeOutcomeSerializer({"account_kept": not too_young}).data)

    @extend_schema(request=AgeAnswerSerializer, responses=AgeOutcomeSerializer)
    @action(detail=False, methods=["post"], url_path="me/age")
    def answer(self, request):
        """Their birth date. Read only while it is owed: a session alone can't delete an account with it later."""
        person = self._person()
        if not requirement(person).required:
            return self._outcome(person, too_young=False)
        asked = AgeAnswerSerializer(data=request.data)
        asked.is_valid(raise_exception=True)
        too_young = asked.validated_data["too_young"]
        if not too_young:
            remember_checked(person, minimum_age())
            person.save()
        return self._outcome(person, too_young)

    @extend_schema(request=None, responses=AgeOutcomeSerializer)
    @action(detail=False, methods=["post"], url_path="me/age/store")
    def store(self, request):
        """The app's store says they are too young. It can only take away: there is no way to say the opposite. A
        new account, or one that owes its birth date, is deleted; any other, and every staff account, is kept, and
        the app signs out."""
        person = self._person()
        new = person.created_at > timezone.now() - NEW_FOR
        deletes = asks_the_store() and not is_exempt(person) and (new or requirement(person).required)
        return self._outcome(person, too_young=deletes)
