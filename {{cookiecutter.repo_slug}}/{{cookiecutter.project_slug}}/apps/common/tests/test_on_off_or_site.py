import pytest
from django.core.exceptions import ImproperlyConfigured

from apps.common.on_off_or_site import between, number_or_site, on_off_or_site, one_of


@pytest.mark.parametrize(("given", "read"), [("on", True), (" Off ", False), ("SITE", "site")])
def test_a_switch_is_on_off_or_the_sites(given, read):
    assert on_off_or_site("A__SETTING", given) is read or read == on_off_or_site("A__SETTING", given)


@pytest.mark.parametrize(("given", "read"), [("16", 16), (" 0 ", 0), ("Site", "site")])
def test_a_number_is_whole_or_the_sites(given, read):
    assert number_or_site("A__SETTING", given) == read


def test_anything_else_stops_the_start_by_name():
    with pytest.raises(ImproperlyConfigured) as switch:
        on_off_or_site("A__SETTING", "yes")
    with pytest.raises(ImproperlyConfigured) as number:
        number_or_site("A__SETTING", "-1")

    assert str(switch.value) == "A__SETTING is 'yes'; it is one of on, off, site"
    assert str(number.value) == "A__SETTING is '-1'; it is a whole number, 0 for off, or site"


@pytest.mark.parametrize("value", [7, 30, 89])
def test_a_number_within_its_limits_is_taken(value):
    assert between("A__SETTING", value, 7, 89) == value


@pytest.mark.parametrize("value", [6, 90])
def test_one_beyond_them_stops_the_start_by_name(value):
    with pytest.raises(ImproperlyConfigured) as raised:
        between("A__SETTING", value, 7, 89)

    assert str(raised.value) == f"A__SETTING is {value}; it is from 7 to 89"


def test_one_of_a_few_is_taken_and_any_other_stops_the_start_by_name():
    known = {"a": 1, "b": 2}
    assert one_of("A__SETTING", "b", known) == "b"

    with pytest.raises(ImproperlyConfigured) as raised:
        one_of("A__SETTING", "c", known)

    assert str(raised.value) == "A__SETTING is 'c'; it is one of a, b"
