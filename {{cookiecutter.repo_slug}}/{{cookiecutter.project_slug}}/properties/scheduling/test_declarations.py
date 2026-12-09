"""A housekeeping task is beat's, and staff's to see, exactly while the feature it cleans up after is on."""

from unittest import mock

from django.test import override_settings
from hypothesis import given
from hypothesis import strategies as st
from isik.django import scheduling

{% if cookiecutter.oauth_provider != "excluded" -%}
from apps.oauth_provider.mode import MODES
{% endif -%}
from apps.scheduling import declarations
{%- if cookiecutter.oauth_provider == "excluded" %}


# Generated without the provider: the modes it would have, none of which declares its cleanup.
MODES = ("off", "approval", "auto")
{%- endif %}


@given(
    oauth_provider_mode=st.sampled_from(MODES),
    signup_open=st.booleans(),
    mfa_enabled=st.booleans(),
    mfa_required_from=st.sampled_from(["", "2030-06-10"]),
)
def test_a_housekeeping_task_is_declared_exactly_while_its_feature_is_on(
    oauth_provider_mode, signup_open, mfa_enabled, mfa_required_from
):
    with (
        override_settings(
            OAUTH_PROVIDER_MODE=oauth_provider_mode,
            SIGNUP_OPEN=signup_open,
            MFA_ENABLED=mfa_enabled,
            MFA_REQUIRED_FROM=mfa_required_from,
        ),
        mock.patch.object(scheduling, "declared", {}),
    ):
        declarations.declare_switched_tasks()
        declared = set(scheduling.declared)

{%- if cookiecutter.oauth_provider == "excluded" %}
    assert "clear_expired_tokens" not in declared
{%- else %}
    assert ("clear_expired_tokens" in declared) == (oauth_provider_mode != "off")
{%- endif %}
    assert ("remove_unverified_accounts" in declared) == signup_open
    assert ("remind_of_second_factor" in declared) == (mfa_enabled and bool(mfa_required_from))
