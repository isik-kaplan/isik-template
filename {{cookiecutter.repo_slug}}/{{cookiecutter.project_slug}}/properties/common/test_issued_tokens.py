"""What a token this project hands out looks like, whatever the project and the sort of token."""

import re

import pytest
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.issued_tokens import is_of, issue, token_prefix


prefixes = st.from_regex(r"[a-z0-9]{1,12}", fullmatch=True)
SORTS = ["pat", "oat", "ort", "ocs"]


@given(prefix=prefixes, sort=st.sampled_from(SORTS))
def test_a_token_is_of_its_own_sort_alone_and_fit_for_a_header(prefix, sort):
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr("apps.common.issued_tokens.settings.TOKEN_PREFIX", token_prefix(prefix), raising=False)
        token = issue(sort)

    assert token.startswith(f"{prefix}_{sort}_v1_")
    # What RFC 6750 allows, less what a double click stops at.
    assert re.fullmatch(r"[A-Za-z0-9_-]+", token)
    assert [each for each in SORTS if is_of(each, token)] == [sort]
    # Made before tokens had a prefix.
    assert is_of(sort, token.removeprefix(f"{prefix}_"))


@example("acme")
@example("acme_co")
@example("acme:co")
@example("")
@given(st.text(max_size=8))
def test_any_text_is_a_prefix_as_it_is_or_refused(name):
    if re.fullmatch(r"[a-z0-9]+", name):
        assert token_prefix(name) == name
    else:
        with pytest.raises(ValueError, match="TOKENS__PREFIX is lowercase letters and digits"):
            token_prefix(name)
