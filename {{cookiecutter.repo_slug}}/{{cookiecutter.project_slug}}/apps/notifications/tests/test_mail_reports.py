"""A mail provider is an adapter: another one is a class and a name in the settings, and the address stays."""

import base64
import hashlib
import hmac
import json

import pytest
from django.test import RequestFactory
from django.utils import timezone
from isik.django.apps.inbound import sources
from isik.django.apps.inbound.choices import PayloadKept
from isik.django.apps.inbound.sources import SharedSecret, Unverified, handler_for
from isik.django.apps.inbound.swapping import get_inbound_event_model
from isik.django.apps.inbound.views import receive
from isik.django.bounces import Bounce, BounceStage, email_bounced

from apps.notifications import mail_reports
from apps.notifications.inbound_sources import MAIL_REPORTS, declare
from apps.users.models.refused_address import RefusedAddress
from apps.users.tests.conftest import alice  # noqa: F401 - shared with the users app's tests


class Pigeon(mail_reports.MailReports):
    name = "pigeon"

    def verifier(self):
        return SharedSecret(header="X-Pigeon", secrets=lambda request: ["coo"])

    def events(self, request, payload):
        return payload["birds"]

    def event_id(self, request, event):
        return event["ring"]

    def event_type(self, request, event):
        return event["news"]

    def bounces(self, event):
        return [
            Bounce(
                address=event["to"],
                stage=BounceStage.RCPT_TO,
                code=550,
                enhanced="5.1.1",
                text="No such roof",
                permanent=True,
                when=timezone.now(),
            )
        ]


@pytest.fixture
def pigeon(monkeypatch, settings):
    monkeypatch.setattr(sources, "sources", dict(sources.sources))
    monkeypatch.setattr("isik.django.apps.inbound.views.sources", sources.sources)
    monkeypatch.setattr("isik.django.apps.inbound.pipeline.sources", sources.sources)
    monkeypatch.setattr(sources, "handlers", dict(sources.handlers))
    settings.BOUNCE_ADAPTERS = {"pigeon": f"{__name__}.Pigeon"}
    settings.BOUNCE_ADAPTER = "pigeon"
    return declare(mail_reports.mail_reports())


def _arrives(source, address):
    bird = {"ring": "1", "news": "lost", "to": address}
    request = RequestFactory().post(
        "/", json.dumps({"birds": [bird]}), content_type="application/json", headers={"X-Pigeon": "coo"}
    )
    return receive(request, source).status_code


def test_the_one_picked_is_in_use():
    assert MAIL_REPORTS == "stalwart"
    assert type(mail_reports.mail_reports()) is mail_reports.Stalwart
    assert sources.sources[MAIL_REPORTS].payload_kept == PayloadKept.UNTIL_HANDLED
    assert handler_for(MAIL_REPORTS, "anything") is not None


@pytest.mark.django_db
def test_a_projects_own_is_taken_and_counts_only_for_mail_of_ours(pigeon, alice):  # noqa: F811
    assert _arrives(pigeon, alice.email) == 200

    event = get_inbound_event_model().objects.get()
    assert (event.source, event.event_type, event.state, event.payload) == ("pigeon", "lost", "processed", None)
    # Alice exists, and we wrote nothing to her.
    assert not RefusedAddress.objects.exists()


def _signed(key, body=b'{"events": []}'):
    signature = base64.b64encode(hmac.new(key.encode(), body, hashlib.sha256).digest()).decode()
    return RequestFactory().post("/", body, content_type="application/json", headers={"X-Signature": signature})


def test_stalwarts_are_signed_with_the_key_set_when_they_come(settings):
    verifier = mail_reports.Stalwart().verifier()
    # The spelling Stalwart's documentation gives; Django reads a header in any.
    assert verifier.header == "X-Signature"

    settings.BOUNCE_WEBHOOK_KEY = "one"
    verifier.verify(_signed("one"))
    settings.BOUNCE_WEBHOOK_KEY = "two"
    verifier.verify(_signed("two"))
    with pytest.raises(Unverified):
        verifier.verify(_signed("one"))


def test_a_stalwart_report_sent_again_is_the_same_whatever_its_counter():
    event = {"id": "1", "type": "delivery.failed", "data": {"to": "ada@x.test"}}
    named = mail_reports.Stalwart().event_id

    assert named(None, event) == named(None, {**event, "id": "2"})
    assert named(None, event) != named(None, {**event, "type": "delivery.delivered"})


@pytest.mark.django_db
def test_a_bounce_is_told_as_from_the_provider_in_use(pigeon):
    told = []

    def hear(sender, bounce, **kwargs):
        told.append((sender, bounce.address))

    email_bounced.connect(hear)
    try:
        assert _arrives(pigeon, "ada@x.test") == 200
    finally:
        email_bounced.disconnect(hear)

    assert told == [(Pigeon, "ada@x.test")]
