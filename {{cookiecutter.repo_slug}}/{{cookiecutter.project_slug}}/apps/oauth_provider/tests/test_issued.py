"""Which sort each thing handed out says it is, so whoever finds one can tell what it opens."""

from apps.common.issued_tokens import is_of
from apps.oauth_provider.issued import ClientSecret, access_token, refresh_token


def test_each_says_what_it_is():
    assert is_of("oat", access_token(None))
    assert is_of("ort", refresh_token(None))
    assert is_of("ocs", ClientSecret().hash())
