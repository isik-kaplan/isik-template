"""Every notification that reaches the inbox is about something it can be narrowed to."""

import pytest
from isik.django.apps.notifications.channels import Channel
from isik.django.apps.notifications.kinds import kinds

from apps.notifications.models import InboxItem
from apps.notifications.topics import KINDS, TOPICS, Topic, about, topic_of


def test_every_kind_the_inbox_gets_has_a_topic():
    # One of a project's own that names none is still found, under OTHER.
    assert set(TOPICS) == {name for name, kind in kinds().items() if Channel.INBOX in kind.reachable_channels}


def test_no_kind_has_two_topics_and_no_topic_is_empty():
    assert sum(len(named) for named in KINDS.values()) == len(TOPICS)
    assert set(KINDS) == set(Topic) - {Topic.OTHER}
    assert all(KINDS.values())


@pytest.mark.django_db
def test_a_kind_without_a_topic_is_other(monkeypatch, alice, inbox_item):
    monkeypatch.delitem(TOPICS, "signed_out_by_policy")
    monkeypatch.setitem(KINDS, Topic.SECURITY, KINDS[Topic.SECURITY] - {"signed_out_by_policy"})
    other, changed = inbox_item(alice, "signed_out_by_policy"), inbox_item(alice, "account_changed")

    assert (topic_of("signed_out_by_policy"), topic_of("account_changed")) == (Topic.OTHER, Topic.SECURITY)
    assert list(about(InboxItem.objects.all(), [Topic.OTHER])) == [other]
    assert list(about(InboxItem.objects.all(), [Topic.SECURITY])) == [changed]
    assert set(about(InboxItem.objects.all(), [Topic.SECURITY, Topic.OTHER])) == {other, changed}
    assert not about(InboxItem.objects.all(), [Topic.ANNOUNCEMENTS])
