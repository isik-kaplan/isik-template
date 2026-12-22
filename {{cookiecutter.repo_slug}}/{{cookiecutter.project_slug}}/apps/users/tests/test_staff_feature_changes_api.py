"""What a feature changes, as staff read and tune it: whether it is offered, and its rows in every effect."""

from types import SimpleNamespace

import pytest
from django.contrib.postgres.fields import ArrayField
from django.db import models
from isik.django.apps.features import declarations, effects
from isik.django.apps.features.declarations import FeatureName
from isik.django.apps.features.effects import Combine, effect_field
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.features.effect_kinds import kind_of
from apps.features.models import Feature
from apps.users.permissions import Permission


CHANGES = api_path("features:feature-changes-list")
CHANGE = api_path("features:feature-changes-change")


def _column(name, field, baseline, combine):
    made = effect_field(field, baseline=baseline, combine=combine)
    made.set_attributes_from_name(name)
    made.verbose_name = name.replace("_", " ")
    return made


class Seats:
    """An effect without a table: the rows the view writes are kept here, the way a model keeps them."""

    rows = {}
    _meta = SimpleNamespace(verbose_name="seats")
    columns = [
        _column("seats", models.PositiveIntegerField(), 3, Combine.MAX),
        _column("priority", models.BooleanField(), False, Combine.ANY),
    ]

    def __init__(self, feature=None):
        self.feature, self.seats, self.priority = feature, None, None
        self._state = SimpleNamespace(adding=True)

    @classmethod
    def effect_fields(cls):
        return cls.columns

    @classmethod
    def row_of(cls, feature):
        return cls.rows.get(None if feature is None else feature.name)

    @classmethod
    def for_feature(cls, name):
        row = cls.rows.get(name)
        return {} if row is None else row.sets()

    def sets(self):
        values = {"seats": self.seats, "priority": self.priority}
        return {name: value for name, value in values.items() if value is not None}

    def save(self):
        self._state.adding = False
        Seats.rows[None if self.feature is None else self.feature.name] = self

    def delete(self):
        del Seats.rows[None if self.feature is None else self.feature.name]


@pytest.fixture
def seats():
    # The registry's own dict, which the view and its serializer hold: swapped in place, and put back.
    kept = dict(effects.effects)
    effects.effects.clear()
    effects.effects["billing.seats"] = Seats
    Seats.rows = {}
    yield Seats
    effects.effects.clear()
    effects.effects.update(kept)


@pytest.fixture
def pro(db, monkeypatch):
    monkeypatch.setitem(declarations.features, "pro", FeatureName("pro", label="Pro"))
    monkeypatch.setitem(declarations.features, "extra_seats", FeatureName("extra_seats", adds=True))
    Feature.objects.get_or_create(name="extra_seats")
    return Feature.objects.get_or_create(name="pro")[0]


@pytest.fixture
def tuner(signed_in):
    signed_in.user_permissions.add(*rows_named([str(Permission.FEATURES_GRANT_FEATURE)]))
    return signed_in


@pytest.fixture
def change(client, headless):
    """Posts a change, proving who is acting first: a proof is spent by the one act it allows."""

    def post(body):
        headless.prove()
        return client.post(CHANGE, body, content_type="application/json")

    return post


@pytest.mark.parametrize(
    ("field", "kind"),
    [
        (models.BooleanField(), "boolean"),
        (ArrayField(models.CharField(max_length=4)), "list"),
        (models.PositiveIntegerField(), "integer"),
        (models.DecimalField(max_digits=4, decimal_places=1), "number"),
        (models.FloatField(), "number"),
        (models.CharField(max_length=4), "text"),
    ],
)
def test_each_column_is_edited_as_its_kind(field, kind):
    assert kind_of(field) == kind


def test_staff_read_every_effect_with_what_the_feature_sets_and_what_the_rest_inherit(client, signed_in, seats, pro):
    signed_in.is_staff = True
    signed_in.save()
    row = seats(pro)
    row.seats = 10
    row.save()

    shown = client.get(CHANGES, {"feature": "pro"}).json()

    assert shown == {
        "feature": "pro",
        "offered": False,
        "adds": False,
        "effects": [
            {
                "key": "billing.seats",
                "label": "seats",
                "columns": [
                    {"name": "seats", "label": "seats", "kind": "integer", "combine": "max", "baseline": 3},
                    {"name": "priority", "label": "priority", "kind": "boolean", "combine": "any", "baseline": False},
                ],
                "sets": {"seats": 10},
            }
        ],
    }


def test_the_baseline_is_read_with_no_feature_and_an_add_on_says_so(client, signed_in, seats, pro):
    signed_in.is_staff = True
    signed_in.save()

    baseline = client.get(CHANGES).json()
    add_on = client.get(CHANGES, {"feature": "extra_seats"}).json()

    assert (baseline["feature"], baseline["offered"], baseline["effects"][0]["sets"]) == (None, None, {})
    assert add_on["adds"] is True


def test_an_undeclared_feature_is_refused(client, signed_in, seats):
    signed_in.is_staff = True
    signed_in.save()

    response = client.get(CHANGES, {"feature": "nothing"})

    assert response.status_code == 400
    assert response.json() == {"feature": [{"message": "No feature by that name is declared.", "code": "invalid"}]}


def test_a_holder_of_the_permission_offers_it_and_sets_and_clears_its_values(change, tuner, seats, pro):
    set_ = change({"feature": "pro", "offered": True, "effects": {"billing.seats": {"seats": "12"}}})
    cleared = change({"feature": "pro", "effects": {"billing.seats": {"seats": None}}})

    assert set_.status_code == 200, set_.content
    assert (set_.json()["offered"], set_.json()["effects"][0]["sets"]) == (True, {"seats": 12})
    assert Feature.objects.get(name="pro").offered is True
    # Clearing the last value it set leaves no row behind.
    assert (cleared.json()["effects"][0]["sets"], Seats.rows) == ({}, {})


def test_a_feature_is_offered_with_no_effects_named(change, tuner, seats, pro):
    response = change({"feature": "pro", "offered": True})

    assert (response.status_code, response.json()["offered"]) == (200, True)


def test_clearing_what_no_row_sets_makes_no_row(change, tuner, seats, pro):
    response = change({"feature": "pro", "effects": {"billing.seats": {"seats": None}}})

    assert (response.status_code, Seats.rows) == (200, {})


def test_the_baseline_is_changed_with_no_feature_and_is_nobody_s_to_offer(change, tuner, seats):
    changed = change({"effects": {"billing.seats": {"priority": True}}})
    offered = change({"offered": True})

    assert changed.json()["effects"][0]["sets"] == {"priority": True}
    assert offered.status_code == 400
    assert offered.json() == {"offered": [{"message": "The baseline is nobody's to offer.", "code": "invalid"}]}


def test_values_are_checked_against_their_columns_and_nothing_is_saved_otherwise(change, tuner, seats, pro):
    response = change(
        {
            "feature": "pro",
            "effects": {
                # An unknown effect first: the ones after it are still checked.
                "billing.nothing": {"seats": 1},
                "billing.seats": {"seats": -1, "colour": "red", "shade": "dark", "priority": True},
            },
        },
    )

    assert response.status_code == 400
    assert response.json()["effects"] == {
        "billing.nothing": [{"message": "No effect by that key.", "code": "invalid"}],
        "billing.seats": {
            "seats": [{"message": "Ensure this value is greater than or equal to 0.", "code": "invalid"}],
            "colour": [{"message": "No such column.", "code": "invalid"}],
            "shade": [{"message": "No such column.", "code": "invalid"}],
        },
    }
    assert Seats.rows == {}


def test_staff_without_the_permission_only_read(client, change, signed_in, seats, pro):
    signed_in.is_staff = True
    signed_in.save()

    assert client.get(CHANGES).status_code == 200
    assert change({"feature": "pro", "offered": True}).status_code == 403


def test_anybody_else_reads_nothing(client, signed_in, seats):
    assert client.get(CHANGES).status_code == 403
