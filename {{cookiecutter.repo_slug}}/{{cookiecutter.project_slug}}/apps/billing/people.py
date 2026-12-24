"""Whose purchase a store event is about, read off its payload: the app signs into the store with the account's id."""

from itertools import chain
from uuid import UUID

from django.db.models import Q

from apps.users.models.user import User


ONE = ("app_user_id", "original_app_user_id")
# The receiving side of a transfer first: the purchase is theirs now.
SEVERAL = ("aliases", "transferred_to", "transferred_from")


def _account_ids(event):
    # Nothing here may raise: an event the handler can't read is the one staff most need to see.
    told = (event.payload or {}).get("event", {})
    several = [told[field] for field in SEVERAL if isinstance(told.get(field), list)]
    for name in (*(told.get(field) for field in ONE), *chain.from_iterable(several)):
        try:
            yield UUID(str(name))
        except ValueError:
            # The store's own anonymous ids name nobody here.
            continue


def with_people(events):
    """`events` as a list, each with its `person`: the first account it names, or None. One query for them all."""
    named = [(event, list(_account_ids(event))) for event in events]
    people = User.objects.in_bulk({each for _, ids in named for each in ids})
    for event, ids in named:
        event.person = next((people[each] for each in ids if each in people), None)
    return [event for event, _ in named]


def about(person):
    """The events naming the account `person`, as a filter."""
    named = Q()
    for field in ONE:
        named |= Q(**{f"payload__event__{field}": str(person)})
    for field in SEVERAL:
        named |= Q(**{f"payload__event__{field}__contains": [str(person)]})
    return named
