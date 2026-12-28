"""An address says what it is for, never who is behind it: changing provider is changing an adapter."""

import re

import pytest
from django.conf import settings
from django.urls import Resolver404, get_resolver
from django_hosts.resolvers import get_host_patterns
from isik.django.apps.inbound.mail_reports import BUILT_IN
from isik.django.apps.inbound.sources import sources

from apps.common.logging.addresses import routes


NAMED_IN_SETTINGS = [*BUILT_IN, *getattr(settings, "BILLING_BACKENDS", ())]
OTHERS = ["expo", "garage", "minio", "rabbitmq", "redis", "sentry", "smtp", "twilio"]


@pytest.mark.parametrize("provider", sorted({*sources, *NAMED_IN_SETTINGS, *OTHERS}))
def test_no_address_names_a_provider_or_takes_its_name(provider):
    words = routes().words
    assert "inbound" in words
    assert [word for word in words if provider in re.split(r"[^a-z0-9]", word.lower())] == []
    for host in get_host_patterns():
        with pytest.raises(Resolver404):
            get_resolver(host.urlconf).resolve(f"/v0/inbound/{provider}/")
