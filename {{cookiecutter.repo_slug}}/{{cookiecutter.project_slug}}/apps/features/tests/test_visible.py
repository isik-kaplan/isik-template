"""A switched-off feature's grant and the settings it unlocks: shown only while its switch is on."""

import pytest

from apps.common.links import api_path


FEATURES = api_path("features:features-list")
SETTINGS = api_path("features:settings-list")


def _names(client, path):
    return {entry["name"] for entry in client.get(path).json()}
{%- if cookiecutter.webhooks == "users" %}


@pytest.mark.django_db
def test_webhooks_feature_is_shown_while_they_are_on(client, signed_in):
    assert "webhooks" in _names(client, FEATURES)


@pytest.mark.django_db
def test_webhooks_switched_off_neither_is_shown_and_the_rest_stay(client, signed_in, webhooks_off):
    features = _names(client, FEATURES)
    settings = _names(client, SETTINGS)

    assert "webhooks" not in features
    assert "two_factor_required" in settings


@pytest.mark.django_db
def test_a_setting_the_switched_off_feature_unlocks_is_hidden_with_it(client, signed_in, webhooks_off, monkeypatch):
    from isik.django.apps.features import declarations

    # No setting is unlocked by webhooks as shipped; one that were would go with them.
    unlocked = {"webhooks": ["two_factor_required"]}
    monkeypatch.setattr(declarations, "settings_unlocked_by", lambda feature: unlocked.get(str(feature), []))

    assert "two_factor_required" not in _names(client, SETTINGS)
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
