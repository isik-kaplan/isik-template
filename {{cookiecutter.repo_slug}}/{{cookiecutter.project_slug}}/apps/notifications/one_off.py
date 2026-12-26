"""Saying something once: to everybody a filter finds (`announce`), or to one person as something first happens
(`tell_once`)."""

from django.db import transaction
from django.utils import timezone
from isik.django.apps.notifications import conf
from isik.django.apps.notifications.channels import Channel
from isik.django.apps.notifications.kinds import raise_notice

from apps.notifications.kinds import ONE_OFF, ONE_OFF_FORCED, ONE_OFF_MARKETING
from apps.notifications.models import OneOffNotice, OneOffReceipt
from apps.users.people_search import people_matching
from apps.users.tasks.unverified import never_verified


def one_off_channels():
    """Those a one-off may go out on: every one turned on but the webhook, which reaches no person."""
    return [channel for channel in conf.setting("CHANNELS") if channel != Channel.WEBHOOK]


def _checked(channels, *, forced, marketing):
    if not channels or set(channels) - set(one_off_channels()):
        raise ValueError(f"A one-off notice goes out on some of {one_off_channels()}, not {channels}.")
    if forced and marketing:
        raise ValueError("Marketing is never forced on somebody.")
    return [channel for channel in one_off_channels() if channel in channels]


def people_for(audience, at):
    """Who it reaches: not a closed account, one made later, or an address nobody proved, which may be a stranger's."""
    people = people_matching(audience).filter(is_active=True, created_at__lte=at)
    return people.exclude(pk__in=never_verified().values("pk"))


def _kind(*, forced, marketing):
    if marketing:
        return ONE_OFF_MARKETING
    return ONE_OFF_FORCED if forced else ONE_OFF


def _say(person_pk, *, title, body, channels, forced, marketing):
    said = {"user": str(person_pk), "title": title, "body": body, "one_off_channels": list(channels)}
    raise_notice(_kind(forced=forced, marketing=marketing), snapshot=said)


def announce(title, body, *, channels, audience=None, forced=False, marketing=False):
    """Sends `title` and `body` to everybody `audience` finds, the People page's filters: {"labels": ["partner"]}."""
    channels = _checked(channels, forced=forced, marketing=marketing)
    audience = audience or {}
    people_matching(audience)
    return OneOffNotice.objects.create(
        title=title,
        body=body,
        audience=audience,
        channels=channels,
        forced=forced,
        marketing=marketing,
        status=OneOffNotice.Status.SENDING,
        sending_from=timezone.now(),
    )


@transaction.atomic
def tell_once(person, key, title, body, *, channels, forced=False, marketing=False):
    """Tells `person` this the first time it is called with `key` for them, however often it is. Whether it did."""
    channels = _checked(channels, forced=forced, marketing=marketing)
    _receipt, first = OneOffReceipt.objects.get_or_create(user=person, key=key)
    if first:
        _say(person.pk, title=title, body=body, channels=channels, forced=forced, marketing=marketing)
    return first


@transaction.atomic
def send_a_batch(pk, at_once):
    """Writes the next `at_once` people's notices, moving on in the same transaction, so nobody is told twice."""
    # Skipped while another run holds it: that one is writing this very batch.
    waiting = OneOffNotice.objects.select_for_update(skip_locked=True)
    one_off = waiting.filter(pk=pk, status=OneOffNotice.Status.SENDING).first()
    if one_off is None:
        return None
    people = people_for(one_off.audience, one_off.sending_from)
    if one_off.last_user is not None:
        people = people.filter(pk__gt=one_off.last_user)
    # A filter that joins may find somebody twice.
    pks = list(people.order_by("pk").values_list("pk", flat=True).distinct()[:at_once])
    for person_pk in pks:
        _say(
            person_pk,
            title=one_off.title,
            body=one_off.body,
            channels=one_off.channels,
            forced=one_off.forced,
            marketing=one_off.marketing,
        )
    one_off.reached += len(pks)
    one_off.last_user = pks[-1] if pks else one_off.last_user
    if len(pks) < at_once:
        one_off.status = OneOffNotice.Status.SENT
    one_off.save()
    return one_off
