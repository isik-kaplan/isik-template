"""How long a new token may work is the person's longest token lifetime: no limit unless they, or staff, set one."""

from datetime import timedelta

import pytest
from django.utils import timezone
from isik.django.apps.features.operations import force_setting, set_setting

from apps.common.links import api_path
from apps.features.declarations import STAFF
from apps.tokens.models import PersonalAccessToken


LIST = api_path("users:personal-access-tokens-list")
REASON = "Shortened while this account's tokens are being reviewed."
NEVER = object()


def _make(client, headless, days=None):
    # A proof is spent on each token made.
    headless.prove()
    body = {"name": "CI"}
    if days is NEVER:
        body["expires_at"] = None
    elif days is not None:
        body["expires_at"] = (timezone.now() + timedelta(days=days)).isoformat()
    return client.post(LIST, body, content_type="application/json")


def _lifetime_of(response):
    expires_at = PersonalAccessToken.objects.get(pk=response.json()["id"]).expires_at
    return expires_at and round((expires_at - timezone.now()) / timedelta(days=1))


@pytest.mark.django_db
def test_with_no_limit_a_token_may_never_expire_or_last_any_while(client, signed_in, headless):
    assert _lifetime_of(_make(client, headless)) is None
    assert _lifetime_of(_make(client, headless, days=NEVER)) is None
    assert _lifetime_of(_make(client, headless, days=3000)) == 3000


@pytest.mark.django_db
def test_under_a_limit_a_token_lasts_it_at_most(client, signed_in, headless):
    set_setting(signed_in, "token_lifetime_days", 60)

    assert _lifetime_of(_make(client, headless)) == 60
    assert _lifetime_of(_make(client, headless, days=59)) == 59
    for asked in (61, NEVER):
        response = _make(client, headless, days=asked)
        assert response.status_code == 400
        assert response.json()["expires_at"] == [
            {"message": "A token of yours can work for at most 60 days.", "code": "invalid"}
        ]


@pytest.mark.django_db
def test_a_limit_staff_forced_wins_over_the_own(client, signed_in, headless):
    set_setting(signed_in, "token_lifetime_days", 60)
    force_setting(signed_in, "token_lifetime_days", 7, source=STAFF, reason=REASON)

    assert _make(client, headless, days=8).status_code == 400
    assert _lifetime_of(_make(client, headless)) == 7


@pytest.mark.django_db
def test_staff_may_force_no_limit_over_an_own_one(client, signed_in, headless):
    set_setting(signed_in, "token_lifetime_days", 7)
    force_setting(signed_in, "token_lifetime_days", None, source=STAFF, reason=REASON)

    assert _lifetime_of(_make(client, headless, days=NEVER)) is None
