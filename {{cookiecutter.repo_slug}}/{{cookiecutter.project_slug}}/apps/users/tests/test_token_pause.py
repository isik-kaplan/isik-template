"""MFA__PAUSE_TOKENS: tokens never prove a second factor, so they wait while their owner must set one up."""

import pytest
from allauth.mfa.models import Authenticator
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from django.test import Client
{%- endif %}
from rest_framework.exceptions import PermissionDenied
{%- if cookiecutter.personal_access_tokens != "excluded" %}

from apps.common.links import api_path
from apps.users.personal_access_tokens import make_token
{%- endif %}
from apps.users.token_pause import refuse_a_paused_token


@pytest.fixture
def required(settings):
    settings.MFA_REQUIRED = "everyone"


@pytest.mark.django_db
def test_while_on_a_token_of_somebody_without_a_factor_is_refused_with_the_gates_code(settings, alice, required):
    settings.MFA_PAUSE_TOKENS = True

    with pytest.raises(PermissionDenied) as refused:
        refuse_a_paused_token(alice)

    assert (str(refused.value.detail), refused.value.get_codes()) == (
        "Set up two-factor authentication to go on.",
        "second_factor_required",
    )


@pytest.mark.django_db
def test_a_factor_or_the_switch_off_lets_the_token_work(settings, alice, required):
    refuse_a_paused_token(alice)
    settings.MFA_PAUSE_TOKENS = True
    Authenticator.objects.create(user=alice, type=Authenticator.Type.TOTP, data={})
    refuse_a_paused_token(alice)
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_a_personal_access_token_answers_403_until_they_set_one_up(settings, alice, required):
    settings.MFA_PAUSE_TOKENS = True
    token = make_token(user=alice, scopes=[], name="CI").issued_token

    def call():
        return Client().get(api_path("users:users-list"), HTTP_AUTHORIZATION=f"Bearer {token}")

    refused = call()
    assert (refused.status_code, refused.json()["code"]) == (403, "second_factor_required")
    Authenticator.objects.create(user=alice, type=Authenticator.Type.TOTP, data={})
    assert call().status_code == 200
{%- endif %}
