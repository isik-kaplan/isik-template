import pytest
from isik.common.config import boolean, config, integer, string
from isik.common.config.exceptions import ConfigError

from apps.common.set_variables import SetVariables


def _read(caster):
    return config({"SETTING": caster}, prefix="BLANK", environ=SetVariables()).SETTING


@pytest.mark.parametrize("caster", [string(missing_default=7), integer(missing_default=7), boolean(missing_default=7)])
def test_a_blank_variable_is_its_default_as_an_unset_one_is(monkeypatch, caster):
    assert _read(caster) == 7

    monkeypatch.setenv("BLANK__SETTING", "")
    assert _read(caster) == 7

    monkeypatch.setenv("BLANK__SETTING", "1")
    assert _read(caster) != 7


def test_a_blank_one_that_must_be_set_stops_the_start_by_name(monkeypatch):
    monkeypatch.setenv("BLANK__SETTING", "")

    with pytest.raises(ConfigError, match="BLANK__SETTING"):
        _read(string())
