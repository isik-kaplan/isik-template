"""Who reports mail that comes back is a setting: another provider is a class, and the address it reports to stays."""

import json

import pytest
from django.utils import timezone
from isik.django.apps.inbound import mail_reports, sources
from isik.django.apps.inbound.sources import SharedSecret
from isik.django.apps.inbound.swapping import get_inbound_event_model
from isik.django.bounces import Bounce, BounceStage

from apps.common.links import api_path
from apps.users.models.refused_address import RefusedAddress
from apps.users.tests.conftest import alice  # noqa: F401 - shared with the users app's tests
from conftest import inbound_set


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
                reported=True,
            )
        ]


def test_stalwart_is_listened_to_until_another_is_named():
    assert mail_reports.adapter_class() is mail_reports.StalwartReports
    assert "stalwart" in sources.sources


@pytest.mark.django_db
def test_a_projects_own_is_heard_at_the_same_address_and_counts_only_for_mail_of_ours(
    client,
    alice,  # noqa: F811
    monkeypatch,
    settings,
):
    settings.ISIK = inbound_set(BOUNCE_ADAPTER=f"{__name__}.Pigeon")["ISIK"]
    # What starting with that setting declares, taken back after.
    monkeypatch.setitem(sources.sources, "pigeon", None)
    monkeypatch.setitem(sources.handlers, ("pigeon", None), None)
    del sources.sources["pigeon"], sources.handlers[("pigeon", None)]
    mail_reports.declare_configured()

    answer = client.post(
        api_path("notifications:mail-reports"),
        json.dumps({"birds": [{"ring": "1", "news": "lost", "to": alice.email}]}),
        content_type="application/json",
        headers={"X-Pigeon": "coo"},
    )

    assert answer.status_code == 200
    event = get_inbound_event_model().objects.get()
    assert (event.source, event.event_type, event.state, event.payload) == ("pigeon", "lost", "processed", None)
    # Alice exists, and we wrote nothing to her.
    assert not RefusedAddress.objects.exists()
