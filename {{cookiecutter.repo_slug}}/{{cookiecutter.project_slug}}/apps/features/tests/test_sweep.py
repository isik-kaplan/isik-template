"""A trial ends with no write, so the sweep is what says it ended - and the endpoint limit follows at once."""

from datetime import timedelta
from unittest import mock

import pytest
from django.utils import timezone
from isik.django.apps.features.operations import grant, sweep_boundaries
from isik.django.apps.features.signals import feature_changed

from apps.features.declarations import WEBHOOKS
from apps.features.models import Feature
from apps.notifications.models import WebhookLimits


@pytest.mark.django_db
def test_a_trial_of_webhooks_ending_is_told_and_takes_its_endpoint_limit_with_it(alice):
    start = timezone.now()
    sweep_boundaries(now=start)
    WebhookLimits.objects.create(feature=Feature.objects.get(name=WEBHOOKS), endpoints=20)
    grant(alice, WEBHOOKS, source="trial", expires_at=start + timedelta(hours=1))
    assert WebhookLimits.for_holder(alice) == {"endpoints": 20}
    told = []

    def heard(sender, holder, feature, held, **kwargs):
        told.append((str(feature), held))

    feature_changed.connect(heard)
    try:
        sweep_boundaries(now=start + timedelta(hours=2))
    finally:
        feature_changed.disconnect(heard)

    assert told == [("webhooks", False)]
    # Read as of then, afresh: what a person holds is read against the clock, and kept on the object read.
    with mock.patch("django.utils.timezone.now", return_value=start + timedelta(hours=2)):
        assert WebhookLimits.for_holder(type(alice).objects.get(pk=alice.pk)) == {"endpoints": 5}
