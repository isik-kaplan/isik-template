"""The inbox by day and by topic: a day is the reader's own, and the counts and marked days follow the same bounds."""

from datetime import UTC, datetime

import pytest

from apps.common.links import api_path
from apps.users.models.user import User


pytestmark = pytest.mark.django_db

INBOX, COUNTS, DAYS = (api_path(f"notifications:inbox-{name}") for name in ("list", "counts", "days"))
# Already the 4th in Tokyo, still the 3rd in Berlin and New York.
LATE = datetime(2031, 3, 3, 20, tzinfo=UTC)
TOKYO, NEW_YORK = {"X-Time-Zone": "Asia%2FTokyo"}, {"X-Time-Zone": "America/New_York"}


@pytest.mark.parametrize(
    ("headers", "day", "found"),
    [
        (TOKYO, "2031-03-04", 1),
        (TOKYO, "2031-03-03", 0),
        (NEW_YORK, "2031-03-03", 1),
        (NEW_YORK, "2031-03-04", 0),
        ({"X-Time-Zone": "Mars/Olympus"}, "2031-03-03", 1),
        ({}, "2031-03-03", 1),
    ],
)
def test_a_day_is_the_readers_own_and_the_servers_where_they_name_none(
    client, signed_in, inbox_item, headers, day, found
):
    inbox_item(signed_in, "account_changed", LATE)
    one_day = {"happened_from": day, "happened_until": day}

    assert len(client.get(INBOX, one_day, headers=headers).json()["results"]) == found
    assert client.get(COUNTS, one_day, headers=headers).json()["total"] == found
    assert (day in client.get(DAYS, {"month": "2031-03-31"}, headers=headers).json()["days"]) is bool(found)


def test_days_run_from_the_first_to_the_end_of_the_last(client, signed_in, inbox_item):
    first, second, third = (
        inbox_item(signed_in, "account_changed", datetime(2031, 3, *at, tzinfo=UTC))
        for at in [(1, 0), (2, 23, 59, 59), (3, 0)]
    )

    def found(**days):
        return {row["id"] for row in client.get(INBOX, days).json()["results"]}

    assert found(happened_from="2031-03-01", happened_until="2031-03-02") == {str(first.pk), str(second.pk)}
    assert found(happened_from="2031-03-03") == {str(third.pk)}
    assert found(happened_until="2031-03-01") == {str(first.pk)}
    assert len(found(happened_until="9999-12-31")) == 3


def test_a_topic_narrows_it_and_the_counts_say_how_many_there_are_of_each(client, signed_in, inbox_item):
    inbox_item(signed_in, "one_off", LATE)
    changed = inbox_item(signed_in, "account_changed", LATE)
    inbox_item(signed_in, "signed_out_by_policy", datetime(2031, 3, 9, tzinfo=UTC), read_at=LATE)
    inbox_item(User.objects.create_user(username="bob", email="bob@example.test"), "one_off", LATE)

    found = client.get(INBOX, {"topic": "security", "happened_until": "2031-03-08"}).json()["results"]
    assert [row["id"] for row in found] == [str(changed.pk)]
    assert client.get(INBOX, {"topic": ["security", "announcements"]}).json()["count"] == 3
    assert client.get(INBOX, {"topic": "nothing"}).status_code == 400
    assert client.get(COUNTS).json() == {"total": 3, "unread": 2, "counts": {"security": 2, "announcements": 1}}
    assert client.get(COUNTS, {"happened_from": "2031-03-05"}).json() == {
        "total": 1,
        "unread": 0,
        # Kept at nothing, so what there is to choose from stays as the days change.
        "counts": {"security": 1, "announcements": 0},
    }


def test_a_months_days_are_its_own_and_theirs_alone(client, signed_in, inbox_item):
    for month, day in [(2, 28), (3, 1), (3, 1), (3, 31), (4, 1)]:
        inbox_item(signed_in, "one_off", datetime(2031, month, day, 12, tzinfo=UTC))
    inbox_item(User.objects.create_user(username="bob", email="bob@example.test"), "one_off", LATE)

    assert client.get(DAYS, {"month": "2031-03-15"}).json() == {"days": ["2031-03-01", "2031-03-31"]}
    assert client.get(DAYS, {"month": "9999-12-31"}).json() == {"days": []}
    assert client.get(DAYS).status_code == client.get(DAYS, {"month": "March"}).status_code == 400
