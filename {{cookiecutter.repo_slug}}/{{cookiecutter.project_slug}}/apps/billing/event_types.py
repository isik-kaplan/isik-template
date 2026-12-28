"""How staff read the types of event the store's backend tells."""

from apps.billing.store_backend import store_backend


def label_of(event_type: str) -> str:
    """One the store has added since reads as it was sent."""
    return str(dict(store_backend().event_types.choices).get(event_type, event_type))
