import pytest
from django.core.exceptions import ImproperlyConfigured

from apps.billing.pairs import lists, pairs


def test_each_pair_maps_its_key_to_its_value_around_any_spaces():
    assert pairs("X", ["pro = pro", "app.monthly=monthly"]) == {"pro": "pro", "app.monthly": "monthly"}
    assert pairs("X", []) == {}


def test_a_key_given_twice_has_its_last_value_or_all_of_them():
    values = ["pro=a", "plus=c", "pro=b"]

    assert pairs("X", values) == {"pro": "b", "plus": "c"}
    assert lists("X", values) == {"pro": ["a", "b"], "plus": ["c"]}


def test_a_value_may_hold_an_equals_sign_of_its_own():
    assert pairs("X", ["pro=a=b"]) == {"pro": "a=b"}


@pytest.mark.parametrize("value", ["pro", "=pro", "pro=", " = "])
def test_a_value_that_isnt_a_pair_refuses_to_start_and_names_its_variable(value):
    with pytest.raises(ImproperlyConfigured) as refused:
        pairs("BILLING__ENTITLEMENTS", [value])

    assert str(refused.value) == f"BILLING__ENTITLEMENTS is comma-separated key=value pairs; {value!r} isn't one"
