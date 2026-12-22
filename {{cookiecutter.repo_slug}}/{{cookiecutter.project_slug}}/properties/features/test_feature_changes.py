"""What a feature changes, drawn: who may change it, which values are taken, what is kept, and who reads a summary."""

import time

import pytest
from django.contrib.postgres.fields import ArrayField
from django.core.cache import cache
from django.db import models, transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.features import declarations, effects
from isik.django.apps.features.declarations import FeatureName
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.features.effect_kinds import kind_of
from apps.features.models import Feature
from apps.users.permissions import Permission
from apps.users.tests import conftest as users
from apps.users.tests.test_staff_feature_changes_api import Seats
from conftest import give_authentication_records


alice = users.alice

CHANGE = api_path("features:feature-changes-change")

FIELDS = st.sampled_from(
    [
        (models.BooleanField(), "boolean"),
        (ArrayField(models.CharField(max_length=4)), "list"),
        (models.PositiveIntegerField(), "integer"),
        (models.BigIntegerField(), "integer"),
        (models.DecimalField(max_digits=4, decimal_places=2), "number"),
        (models.FloatField(), "number"),
        (models.CharField(max_length=4), "text"),
        (models.DurationField(), "text"),
    ]
)


@given(field=FIELDS)
def test_each_column_is_edited_as_what_it_holds(field):
    made, kind = field
    assert kind_of(made) == kind


# A value each column takes, and one it refuses; None clears.
SEATS = st.one_of(st.none(), st.integers(min_value=0, max_value=9), st.sampled_from([-1, "x"]))
PRIORITY = st.one_of(st.none(), st.booleans(), st.just("maybe"))


def _proved(client, person):
    client.force_login(person)
    session = client.session
    give_authentication_records(session, person, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()


@pytest.mark.django_db
@example(holds=True, feature="pro", offered=True, seats=4, priority=None, stray=False, existing=True, elsewhere=False)
@example(
    holds=True, feature="pro", offered=None, seats=None, priority=None, stray=False, existing=True, elsewhere=False
)
@example(
    holds=True, feature="pro", offered=None, seats=None, priority=None, stray=False, existing=False, elsewhere=False
)
@example(holds=True, feature=None, offered=True, seats=None, priority=True, stray=False, existing=True, elsewhere=False)
@example(holds=True, feature="pro", offered=None, seats=-1, priority=True, stray=True, existing=True, elsewhere=False)
@example(holds=True, feature="gone", offered=None, seats=1, priority=None, stray=False, existing=False, elsewhere=True)
@example(holds=False, feature="pro", offered=True, seats=1, priority=None, stray=False, existing=True, elsewhere=False)
@given(
    holds=st.booleans(),
    feature=st.sampled_from([None, "pro", "gone"]),
    offered=st.one_of(st.none(), st.booleans()),
    seats=SEATS,
    priority=PRIORITY,
    stray=st.booleans(),
    existing=st.booleans(),
    elsewhere=st.booleans(),
)
def test_a_change_is_taken_whole_or_not_at_all(
    client, alice, holds, feature, offered, seats, priority, stray, existing, elsewhere
):
    kept = dict(effects.effects)
    with transaction.atomic(), pytest.MonkeyPatch.context() as patch:
        cache.clear()
        patch.setitem(declarations.features, "pro", FeatureName("pro", label="Pro"))
        Feature.objects.update_or_create(name="pro", defaults={"offered": False})
        effects.effects.clear()
        effects.effects["billing.seats"] = Seats
        # A row already or none, so a clear can empty one, or leave none to make.
        Seats.rows = {}
        # An undeclared feature has no row to keep.
        existing = existing and feature != "gone"
        if existing:
            before = Seats(Feature.objects.get(name="pro") if feature else None)
            before.seats = 2
            before.save()
        alice.is_staff = True
        alice.save()
        alice.user_permissions.set(rows_named([str(Permission.FEATURES_GRANT_FEATURE)]) if holds else [])
        _proved(client, alice)
        values = {"seats": seats, "priority": priority} | ({"colour": "red"} if stray else {})
        changed = {"billing.seats": values} | ({"billing.nothing": {"seats": 1}} if elsewhere else {})
        body = {"feature": feature, "effects": changed} | ({} if offered is None else {"offered": offered})

        try:
            response = client.post(CHANGE, body, content_type="application/json")
        finally:
            effects.effects.clear()
            effects.effects.update(kept)

        wrong = (
            feature == "gone"
            or elsewhere
            or stray
            or seats in (-1, "x")
            or priority == "maybe"
            or (feature is None and offered is not None)
        )
        if not holds:
            assert response.status_code == 403
        elif wrong:
            assert response.status_code == 400, response.content
            assert {name: row.seats for name, row in Seats.rows.items()} == ({feature: 2} if existing else {})
        else:
            assert response.status_code == 200, response.content
            # Every column named is set to it, or cleared by a null; a row left setting nothing is gone.
            expected = {
                name: value for name, value in {"seats": seats, "priority": priority}.items() if value is not None
            }
            assert response.json()["effects"][0]["sets"] == expected
            assert (feature in Seats.rows) is bool(expected)
            if feature is not None:
                assert Feature.objects.get(name="pro").offered is bool(offered)


SUMMARY = api_path("features:feature-summaries-detail", "pro")


@pytest.mark.django_db
@given(offered=st.booleans(), visitor=st.sampled_from(["anonymous", "member", "staff"]))
def test_a_summary_is_read_by_anybody_while_offered_and_by_staff_always(client, alice, offered, visitor):
    with transaction.atomic(), pytest.MonkeyPatch.context() as patch:
        patch.setitem(declarations.features, "pro", FeatureName("pro", label="Pro"))
        Feature.objects.update_or_create(name="pro", defaults={"offered": offered})
        client.logout()
        if visitor != "anonymous":
            alice.is_staff = visitor == "staff"
            alice.save()
            client.force_login(alice)

        response = client.get(SUMMARY)

        assert response.status_code == (200 if offered or visitor == "staff" else 404)
