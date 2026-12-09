"""A switched-off feature's grant and the settings it unlocks: shown only while its switch is on."""

import pytest

from apps.common.links import api_path


FEATURES = api_path("features:features-list")
SETTINGS = api_path("features:settings-list")


def _names(client, path):
    return {entry["name"] for entry in client.get(path).json()}
{%- if cookiecutter.webhooks == "users" %}


@pytest.mark.django_db
def test_webhooks_feature_and_limit_are_shown_while_they_are_on(client, signed_in):
    assert "webhooks" in _names(client, FEATURES)
    assert "max_endpoints" in _names(client, SETTINGS)


@pytest.mark.django_db
def test_webhooks_switched_off_neither_is_shown_and_the_rest_stay(client, signed_in, webhooks_off):
    features = _names(client, FEATURES)
    settings = _names(client, SETTINGS)

    assert "webhooks" not in features
    assert "max_endpoints" not in settings
    assert "two_factor_required" in settings
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_the_token_lifetime_is_shown_while_tokens_are_on(client, signed_in):
    assert "token_lifetime_days" in _names(client, SETTINGS)


@pytest.mark.django_db
def test_tokens_switched_off_their_lifetime_is_hidden_and_the_rest_stay(client, signed_in, personal_access_tokens_off):
    settings = _names(client, SETTINGS)

    assert "token_lifetime_days" not in settings
    assert "two_factor_required" in settings
{%- endif %}
