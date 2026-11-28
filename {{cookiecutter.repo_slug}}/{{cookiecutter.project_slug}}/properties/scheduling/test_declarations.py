"""A housekeeping task is beat's, and staff's to see, exactly while the feature it cleans up after is on."""

from unittest import mock

from django.test import override_settings
from hypothesis import given
from hypothesis import strategies as st
from isik.django import scheduling

from apps.oauth_provider.mode import MODES
from apps.scheduling import declarations


@given(oauth_provider_mode=st.sampled_from(MODES), signup_open=st.booleans())
def test_a_housekeeping_task_is_declared_exactly_while_its_feature_is_on(oauth_provider_mode, signup_open):
    with (
        override_settings(OAUTH_PROVIDER_MODE=oauth_provider_mode, SIGNUP_OPEN=signup_open),
        mock.patch.object(scheduling, "declared", {}),
    ):
        declarations.declare_switched_tasks()
        declared = set(scheduling.declared)

    assert ("clear_expired_tokens" in declared) == (oauth_provider_mode != "off")
    assert ("remove_unverified_accounts" in declared) == signup_open
