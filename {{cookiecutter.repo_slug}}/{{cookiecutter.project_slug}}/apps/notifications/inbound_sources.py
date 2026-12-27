"""The mail servers that report what they couldn't deliver, each a source of isik's inbound webhooks. A report is
handled by isik and heard by apps.users.refused_addresses, which counts it against the address where it should.

Another provider's is one more source here, whose handler sends `email_bounced` with what it says."""

from django.conf import settings
from isik.django.apps.inbound.choices import PayloadKept
from isik.django.apps.inbound.stalwart import declare_stalwart_source


STALWART = "stalwart"

# What it says is dropped once handled: the server may report mail that was never ours.
declare_stalwart_source(
    STALWART,
    # Read as asked. With none set, every report is refused.
    secrets=lambda request: [settings.STALWART_WEBHOOK_KEY],
    payload_kept=PayloadKept.UNTIL_HANDLED,
)
