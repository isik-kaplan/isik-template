"""Which store sold each subscription, for those from before `Subscription.store`: read from the events kept."""

from django.apps import apps
from django.db.models.signals import post_migrate

from apps.billing.models import InboundEvent, Subscription
from apps.billing.store_backend import store_backend


def stores_of(references):
    """{reference: the store that sells it}, the latest its events name."""
    backend = store_backend()
    told = InboundEvent.objects.filter(**{f"{backend.reference_lookup}__in": references})
    named = told.order_by("received_at").values_list(backend.reference_lookup, backend.store_lookup)
    return {reference: store for reference, store in named if store}


def fill_stores(**kwargs):
    """Only where none is known, so what an event or a project wrote stays."""
    unknown = Subscription.objects.filter(store="").exclude(reference="")
    for reference, store in stores_of(list(unknown.values_list("reference", flat=True))).items():
        unknown.filter(reference=reference).update(store=store)


post_migrate.connect(fill_stores, sender=apps.get_app_config("billing"), dispatch_uid="billing_fill_stores")
