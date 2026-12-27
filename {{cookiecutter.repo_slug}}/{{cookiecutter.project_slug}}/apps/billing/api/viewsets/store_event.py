from django.db import transaction
from django.utils.translation import gettext_lazy as _
from django_filters import ChoiceFilter, UUIDFilter
from drf_spectacular.utils import extend_schema
from isik.django.apps.billing.revenuecat import RevenueCat
from isik.django.apps.inbound.pipeline import RetryRefused, retry_event
from isik.django.drf.permissions import guarding
from isik.django.drf.viewsets import NoPrecondition
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed, ValidationError
from rest_framework.response import Response

from apps.billing.api.permissions.may_retry_store_events import MayRetryStoreEvents
from apps.billing.api.permissions.may_see_store_events import MaySeeStoreEvents
from apps.billing.api.serializers.store_event import StoreEventSerializer
from apps.billing.api.serializers.store_event_detail import StoreEventDetailSerializer
from apps.billing.api.serializers.store_event_type import StoreEventTypeSerializer
from apps.billing.api.switch import WhileBillingIsOn
from apps.billing.event_types import StoreEventType
from apps.billing.models import InboundEvent
from apps.billing.outcomes import STATES, StoreEventOutcome
from apps.billing.people import about, with_people
from apps.common.api.viewsets import BaseModelViewSet
from apps.common.logging import STORE_EVENT_RETRIED, audit


NOT_FAILED = _("Only an event that failed is retried, and this one hasn't.")


class StoreEventViewSet(WhileBillingIsOn, BaseModelViewSet):
    """What the stores told us about purchases, newest first, and what became of each. retry/ hands one that failed
    to its handler again."""

    model = InboundEvent
    endpoint = "store-events"
    serializer_class = StoreEventSerializer
    permission_classes = [
        MaySeeStoreEvents,
        guarding(MayRetryStoreEvents, actions=["retry"]),
    ]
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = {"event_type": ["exact"]}
    declared_filters = {
        "outcome": ChoiceFilter(
            choices=StoreEventOutcome.choices,
            method=lambda queryset, name, outcome: queryset.filter(state__in=STATES[outcome]),
        ),
        "person": UUIDFilter(method=lambda queryset, name, person: queryset.filter(about(person))),
    }
    search_fields = ["source", "event_type", "event_id", "payload__event__original_transaction_id"]
    ordering_fields = ["received_at"]
    ordering = ["-received_at"]
    precondition_exempt_actions = {
        "retry": NoPrecondition(reason="only an event given up on is retried, so its state is the guard"),
    }

    def get_serializer_class(self):
        return StoreEventSerializer if self.action == "list" else StoreEventDetailSerializer

    def get_queryset(self):
        # The mail server's reports are kept in the same table.
        return super().get_queryset().filter(source=RevenueCat.name)

    def paginate_queryset(self, queryset):
        return with_people(super().paginate_queryset(queryset))

    def get_object(self):
        return with_people([super().get_object()])[0]

    @extend_schema(exclude=True)
    def create(self, request, *args, **kwargs):
        """Refused: an event comes from its store's webhook alone."""
        raise MethodNotAllowed(request.method)

    @extend_schema(responses=StoreEventTypeSerializer(many=True))
    @action(detail=False, methods=["get"], pagination_class=None)
    def types(self, request):
        """Every type of event a store may send, and how staff read each."""
        types = [{"name": name, "label": label} for name, label in StoreEventType.choices]
        return Response(StoreEventTypeSerializer(types, many=True).data)

    @extend_schema(request=None, responses=StoreEventDetailSerializer)
    @action(detail=True, methods=["post"])
    def retry(self, request, *args, **kwargs):
        """Hands an event that failed to its handler again, with a fresh run of attempts. Refused once it was."""
        event = self.get_object()
        with transaction.atomic():
            try:
                retry_event(event)
            except RetryRefused as refused:
                raise ValidationError({"detail": NOT_FAILED}, code="not_failed") from refused
            audit(STORE_EVENT_RETRIED, store_event=str(event.pk), staff=str(request.user.pk))
        return Response(self.get_serializer(self.get_object()).data)
