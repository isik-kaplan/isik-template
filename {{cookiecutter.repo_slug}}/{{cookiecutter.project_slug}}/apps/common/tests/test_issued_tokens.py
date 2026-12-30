import re

import pytest

from apps.common.issued_tokens import is_of, issue, token_prefix


def test_a_token_says_whose_it_is_what_sort_and_which_version(settings):
    settings.TOKEN_PREFIX = "acme"

    token = issue("pat")

    # Only what RFC 6750 allows in a bearer token.
    assert re.fullmatch(r"acme_pat_v1_[A-Za-z0-9_-]{43}", token)
    assert issue("pat") != token


@pytest.mark.parametrize("token", ["pat_x", "acme_pat_v1_x", "2fa_pat_v2_x"])
def test_a_token_is_of_its_sort_under_any_prefix(token):
    assert is_of("pat", token)
    assert not is_of("oat", token)


@pytest.mark.parametrize("token", ["", "pat", "patx", "not-a-pat_x", "acme_oat_v1_pat_x", "acme-pat_x", "Acme_pat_x"])
def test_anything_else_is_not(token):
    assert not is_of("pat", token)


def test_a_prefix_is_lowercase_letters_and_digits():
    assert token_prefix("acme2") == "acme2"


@pytest.mark.parametrize("name", ["", "Acme", "acme_co", "acme:co", "acme-co", "acme "])
def test_any_other_prefix_is_refused(name):
    with pytest.raises(ValueError, match=re.escape(f"TOKENS__PREFIX is lowercase letters and digits, not {name!r}")):
        token_prefix(name)
