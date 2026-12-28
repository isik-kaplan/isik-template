"""The mail provider's reports of mail it couldn't deliver, as a source of isik's inbound webhooks. What each says is
heard by apps.users.refused_addresses, which counts it against the address where it should."""

from isik.django.apps.inbound.choices import PayloadKept
from isik.django.apps.inbound.sources import declare_source, handles
from isik.django.bounces import email_bounced

from apps.notifications.mail_reports import mail_reports


def declare(reports):
    declare_source(
        reports.name,
        verifier=reports.verifier(),
        events=reports.events,
        event_id=reports.event_id,
        event_type=reports.event_type,
        # Dropped once handled: the provider may report mail that was never ours.
        payload_kept=PayloadKept.UNTIL_HANDLED,
    )

    @handles(reports.name)
    def reported(event):
        for bounce in reports.bounces(event.payload):
            email_bounced.send(sender=type(reports), bounce=bounce)

    return reports.name


MAIL_REPORTS = declare(mail_reports())
