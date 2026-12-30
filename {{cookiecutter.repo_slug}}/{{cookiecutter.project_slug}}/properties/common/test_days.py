"""A day somebody picks is one of theirs, whatever their time zone, and the counts and marked days follow it."""

from datetime import UTC, datetime, timedelta
from urllib.parse import quote
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from allauth.account.models import EmailAddress
from django.test import Client
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import api_path
from apps.common.time_zones import zone_named
from apps.notifications.models import Delivery, InboxItem, Notice, NoticeKindPolicy
from apps.notifications.topics import Topic, topic_of
from apps.users.models.user import User


pytestmark = pytest.mark.django_db

# Ahead of the server's day, behind it, one whose clocks change that month, one there isn't, and none.
ZONES = ["Pacific/Kiritimati", "America/New_York", "Europe/Berlin", "Mars/Olympus", ""]
moments = st.datetimes(datetime(2031, 2, 27), datetime(2031, 4, 2), timezones=st.just(UTC))
days = st.dates(datetime(2031, 2, 27).date(), datetime(2031, 4, 2).date())
KINDS = ["account_changed", "one_off", "signed_out_by_policy"]


def _reader():
    token = uuid4().hex
    person = User.objects.create_user(username=token, email=f"{token}@example.test")
    client = Client()
    client.force_login(person)

    def ask(path, zone, **query):
        answer = client.get(path, query, headers={"X-Time-Zone": quote(zone, safe="")} if zone else {})
        assert answer.status_code == 200
        return answer.json()

    return person, ask


def _notify(person, kind, at, read):
    policy = NoticeKindPolicy.objects.get(name=kind)
    delivery = Delivery.objects.create(
        notice=Notice.objects.create(kind=policy), channel="inbox", target_key=str(person.pk)
    )
    item = InboxItem.objects.create(user=person, kind=policy, delivery_id=delivery.pk, read_at=at if read else None)
    InboxItem.objects.filter(pk=item.pk).update(created_at=at)


NIGHT = datetime(2031, 3, 3, 23, 30, tzinfo=UTC)


@example(items=[(KINDS[0], NIGHT, False)], zone="Pacific/Kiritimati", since=NIGHT.date(), until=None, topic="security")
@example(items=[(KINDS[1], NIGHT, True)], zone="", since=None, until=NIGHT.date(), topic="other")
@example(items=[], zone="Mars/Olympus", since=None, until=None, topic=None)
@given(
    items=st.lists(st.tuples(st.sampled_from(KINDS), moments, st.booleans()), max_size=4),
    zone=st.sampled_from(ZONES),
    since=st.none() | days,
    until=st.none() | days,
    topic=st.none() | st.sampled_from([topic.value for topic in Topic]),
)
def test_the_inbox_is_narrowed_counted_and_marked_by_the_readers_own_days(items, zone, since, until, topic):
    person, ask = _reader()
    for kind, at, read in items:
        _notify(person, kind, at, read)
    here = zone_named(zone) or ZoneInfo("UTC")
    dated = [(topic_of(kind), at.astimezone(here).date(), read) for kind, at, read in items]
    asked = {"happened_from": since, "happened_until": until}
    asked = {name: day.isoformat() for name, day in asked.items() if day}
    wanted = [each for each in dated if (not since or each[1] >= since) and (not until or each[1] <= until)]

    counted = ask(api_path("notifications:inbox-counts"), zone, **asked)
    assert counted["total"] == len(wanted)
    assert counted["unread"] == sum(not read for _, _, read in wanted)
    # One there is only outside the days asked for is counted as none, and still named.
    assert counted["counts"] == {about: sum(each[0] == about for each in wanted) for about, _, _ in dated}

    listed = ask(api_path("notifications:inbox-list"), zone, **asked, **({"topic": topic} if topic else {}))
    assert len(listed["results"]) == sum(topic in (None, each[0]) for each in wanted)

    marked = ask(api_path("notifications:inbox-days"), zone, month="2031-03-15")["days"]
    assert marked == sorted({day.isoformat() for _, day, _ in dated if day.month == 3})


@example(addresses=1, zone="Pacific/Kiritimati", off=0)
@example(addresses=0, zone="", off=1)
@given(addresses=st.integers(0, 2), zone=st.sampled_from(ZONES), off=st.integers(-1, 1))
def test_the_activity_log_is_counted_and_marked_by_the_readers_own_days(addresses, zone, off):
    person, ask = _reader()
    for at in range(addresses):
        EmailAddress.objects.create(user=person, email=f"{at}-{person.username}@example.test")
    log = api_path("users:users-history", pk=person.pk)
    rows = ask(log, zone, page_size=100)["results"]
    here = zone_named(zone) or ZoneInfo("UTC")
    happened = [(row["part"], datetime.fromisoformat(row["event_created_at"]).astimezone(here).date()) for row in rows]
    day = happened[0][1] + timedelta(days=off)

    counted = ask(f"{log}counts/", zone, happened_from=day.isoformat(), happened_until=day.isoformat())
    assert counted["counts"] == {part: happened.count((part, day)) for part, _ in happened}
    assert counted["total"] == sum(counted["counts"].values())

    marked = ask(f"{log}days/", zone, month=day.isoformat())["days"]
    assert marked == sorted({on.isoformat() for _, on in happened if (on.year, on.month) == (day.year, day.month)})
