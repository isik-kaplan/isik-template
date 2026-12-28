"""What a mail provider's reports of undelivered mail are read by: one adapter each, picked by EMAIL__BOUNCE_ADAPTER."""

from abc import ABC, abstractmethod

from django.conf import settings
from django.utils.module_loading import import_string
from isik.django.apps.inbound.sources import BodySignature, content_id
from isik.django.apps.inbound.stalwart import bounces_of


class MailReports(ABC):
    # Its key in settings.BOUNCE_ADAPTERS, kept with each report.
    name: str

    @abstractmethod
    def verifier(self):
        """Whose `verify(request)` raises isik's `Unverified` for a request the provider didn't send."""

    @abstractmethod
    def events(self, request, payload):
        """The reports one request holds."""

    @abstractmethod
    def event_id(self, request, event):
        """The same for a report sent again."""

    @abstractmethod
    def event_type(self, request, event):
        """The provider's name for what happened."""

    @abstractmethod
    def bounces(self, event):
        """An isik `Bounce` for each address the report says was refused; none for any other report."""


class Stalwart(MailReports):
    name = "stalwart"

    def verifier(self):
        # Read as asked. With none set, every report is refused.
        return BodySignature(
            header="X-Signature", secrets=lambda request: [settings.BOUNCE_WEBHOOK_KEY], encoding="base64"
        )

    def events(self, request, payload):
        return payload["events"]

    def event_id(self, request, event):
        # Its own id is a counter that starts again with the server.
        return content_id(event, leaving_out=("id",))

    def event_type(self, request, event):
        return event["type"]

    def bounces(self, event):
        return bounces_of(event)


def mail_reports():
    """The adapter in use."""
    return import_string(settings.BOUNCE_ADAPTERS[settings.BOUNCE_ADAPTER])()
