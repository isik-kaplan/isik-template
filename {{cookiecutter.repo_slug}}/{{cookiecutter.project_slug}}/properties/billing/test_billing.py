"""Billing's switch and its settings, as a deployment's environment sets them."""

import pytest
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction
from django.test import Client
from hypothesis import example, given
from hypothesis import strategies as st

from apps.billing.pairs import pairs
from apps.common.links import api_path
from apps.users.models.user import User


NAMES = st.from_regex(r"[a-z0-9._:]{1,12}", fullmatch=True)


@given(mapping=st.dictionaries(NAMES, NAMES, max_size=4), spaced=st.booleans())
def test_pairs_read_back_as_the_mapping_they_were_written_from(mapping, spaced):
    gap = " " if spaced else ""
    assert pairs("X", [f"{key}{gap}={gap}{value}" for key, value in mapping.items()]) == mapping


@given(key=st.sampled_from(["", " "]) | NAMES, value=st.sampled_from(["", " "]) | NAMES, equals=st.booleans())
@example(key="plan", value="pro", equals=True)
def test_anything_but_a_key_and_a_value_either_side_of_an_equals_refuses_to_start(key, value, equals):
    written = f"{key}{'=' if equals else ''}{value}"
    if equals and key.strip() and value.strip():
        assert pairs("X", [written]) == {key: value}
    else:
        with pytest.raises(ImproperlyConfigured):
            pairs("X", [written])


@pytest.mark.django_db
@given(enabled=st.booleans())
def test_off_neither_the_webhook_nor_the_subscriptions_are_there_and_on_both_are(settings, enabled):
    settings.BILLING_ENABLED = enabled
    client = Client()
    with transaction.atomic():
        client.force_login(User.objects.create_user(username="payer", email="payer@example.test"))

        listed = client.get(api_path("billing:subscriptions-list")).status_code
        # No secret is set, so even on, the webhook refuses anybody.
        told = client.post(api_path("billing:inbound", "revenuecat"), "{}", content_type="application/json")

        assert (listed, told.status_code) == ((200, 401) if enabled else (404, 404))
        transaction.set_rollback(True)
