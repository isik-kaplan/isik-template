"""Addresses mail comes back from. A server saying there is no such address stops our notices to it at once, a refusal
that doesn't say why only after a few emails, and one that isn't about the address never does. What somebody asks for,
such as a new password, is always tried."""

from datetime import timedelta

from allauth.account.models import EmailAddress
from allauth.account.signals import email_confirmed
from django.db.models import F, OuterRef, Q, Subquery
from django.db.models.functions import Lower
from django.db.models.signals import post_delete
from django.dispatch import receiver
from isik.django.apps.notifications.channels.email import EmailChannel
from isik.django.apps.notifications.pipeline import record_email
from isik.django.bounces import email_bounced

from apps.common.logging import EMAIL_REFUSED, log
from apps.notifications.models import Delivery, EmailDelivery
from apps.users.models.refused_address import RefusedAddress
from apps.users.site_decides import unclear_bounces


# RFC 3463: no such mailbox, no such domain, a malformed address, a mailbox that moved, a domain taking no mail, and a
# mailbox switched off.
NO_SUCH_ADDRESS = frozenset({"5.1.1", "5.1.2", "5.1.3", "5.1.6", "5.1.10", "5.2.1"})
# Unclear, so counted: these say no more than that the address was refused.
UNCLEAR = frozenset({"5.0.0", "5.1.0", "5.1.4", "5.2.0"})
# A mailbox over its quota, from a server that gives no enhanced status.
FULL = 552
# How long after sending a report of its return may still come: servers give up after five days.
REPORTED_WITHIN = timedelta(days=7)


def judged(bounce):
    """True when it says there is no such address, False when it doesn't say why, None when it isn't about it."""
    if not bounce.against_address:
        return None
    if bounce.enhanced in NO_SUCH_ADDRESS:
        return True
    unclear = bounce.enhanced in UNCLEAR if bounce.enhanced else bounce.code != FULL
    return False if unclear else None


def refused():
    """The addresses our notices skip. Worked out as asked, so a change of the limit counts for those already here."""
    return RefusedAddress.objects.filter(Q(certain=True) | Q(refusals__gte=unclear_bounces()))


def refused_among(addresses):
    asked = {address.lower() for address in addresses}
    return set(refused().filter(address__in=asked).values_list("address", flat=True))


def with_refusals(people):
    """`people`, each with when their address was last refused, and why, while our notices skip it."""
    theirs = refused().filter(address=Lower(OuterRef("email")))
    return people.annotate(
        email_refused_at=Subquery(theirs.values("refused_at")), email_refused_reason=Subquery(theirs.values("reason"))
    )


def forget(address):
    """Writes to it again: it was confirmed, or somebody says it is right."""
    RefusedAddress.objects.filter(address=address.lower()).delete()


def _note(bounce, *, certain):
    noted, _made = RefusedAddress.objects.get_or_create(
        address=bounce.address.lower(), defaults={"refused_at": bounce.when}
    )
    # Counted in the database: two workers may be told at once.
    RefusedAddress.objects.filter(pk=noted.pk).update(
        certain=True if certain else F("certain"),
        refusals=F("refusals") + 1,
        reason=bounce.text[:1000],
        refused_at=bounce.when,
    )


def _came_back(bounce):
    """The email a mail server's later report is about, marked as returned: the latest one sent to the address before
    it. None when we sent none, so another app's mail through the same server is nothing to us."""
    sent = (
        Delivery.objects.filter(
            email__address__iexact=bounce.address,
            sent_at__range=(bounce.when - REPORTED_WITHIN, bounce.when),
        )
        .order_by("-sent_at")
        .first()
    )
    if sent is not None and bounce.permanent:
        EmailDelivery.objects.filter(delivery=sent, returned_at=None).update(returned_at=bounce.when)
    return sent


def note(bounce, *, later):
    """Counts a refusal against its address where it is about it. `later`: a server's report after it took the mail."""
    if later and _came_back(bounce) is None:
        return
    certain = judged(bounce)
    # Only somebody's: an address of no account is nothing to keep.
    if certain is not None and EmailAddress.objects.filter(email__iexact=bounce.address).exists():
        _note(bounce, certain=certain)
        log(EMAIL_REFUSED, reply=bounce.code, enhanced=bounce.enhanced, certain=certain)


def _while_sending(sender):
    return sender is record_email or (isinstance(sender, type) and issubclass(sender, EmailChannel))


@receiver(email_bounced)
def bounced(sender, bounce, **kwargs):
    # Anyone else's word is a report from outside, which must be about an email of ours.
    note(bounce, later=not _while_sending(sender))


@receiver(email_confirmed)
def confirmed(sender, email_address, **kwargs):
    forget(email_address.email)


@receiver(post_delete, sender=EmailAddress)
def gone(sender, instance, **kwargs):
    """Changed for another, or deleted with its account."""
    forget(instance.email)
