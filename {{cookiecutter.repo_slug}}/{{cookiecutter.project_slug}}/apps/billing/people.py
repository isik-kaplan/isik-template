"""Whose purchase a store event is about, by the account ids its backend reads off it."""

from uuid import UUID

from apps.billing.store_backend import store_backend
from apps.users.models.user import User


def _account_ids(event):
    for name in store_backend().account_ids(event.payload):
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
