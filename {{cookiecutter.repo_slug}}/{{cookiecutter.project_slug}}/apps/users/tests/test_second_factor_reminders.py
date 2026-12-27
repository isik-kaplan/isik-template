"""Before MFA__REQUIRED_FROM, everybody it will cover hears once when it starts to, a week before and the day
before - by inbox and mail, whatever they chose."""

import datetime

import pytest
from allauth.mfa.models import Authenticator
from django.core import mail
from django.utils import timezone
from isik.django.apps.notifications.kinds import rendered, text_of, write_notice
from isik.django.apps.tasks.declarations import NOTHING_DONE
from isik.django.scheduling import declared_tasks

from apps.notifications.models import InboxItem, Notice
from apps.users.models.user import User
from apps.users.tasks.second_factor_reminders import due, remind_of_second_factor
from conftest import declare_switched_tasks, deliver_waiting_notices


START = datetime.date(2030, 6, 10)


@pytest.fixture
def dated(settings):
    settings.MFA_REQUIRED = "everyone"
    settings.MFA_REQUIRED_FROM = START.isoformat()


def _sent():
    notices = Notice.objects.filter(kind__name="second_factor_reminder")
    return sorted((notice.variant, notice.snapshot["user"]) for notice in notices)


def _on(days_left):
    return remind_of_second_factor(today=START - datetime.timedelta(days=days_left))


@pytest.mark.parametrize(
    ("days_left", "variant"), [(30, "covered"), (8, "covered"), (7, "week"), (2, "week"), (1, "day")]
)
def test_the_most_urgent_stage_due_is_sent(days_left, variant):
    assert due(days_left) == variant


@pytest.mark.django_db
def test_each_stage_goes_once_to_each_person_without_a_factor(dated, alice):
    has_one = User.objects.create_user(username="bob", email="bob@example.test")
    Authenticator.objects.create(user=has_one, type=Authenticator.Type.TOTP, data={})
    User.objects.create_user(username="gone", email="gone@example.test", is_active=False)

    assert (_on(30), _on(20), _on(7), _on(6), _on(1), _on(1)) == (
        1,
        NOTHING_DONE,
        1,
        NOTHING_DONE,
        1,
        NOTHING_DONE,
    )
    assert _sent() == [("covered", str(alice.pk)), ("day", str(alice.pk)), ("week", str(alice.pk))]


@pytest.mark.django_db
def test_somebody_first_covered_late_hears_only_the_stage_due(dated, alice):
    _on(1)

    assert _sent() == [("day", str(alice.pk))]
    assert _on(7) is NOTHING_DONE


@pytest.mark.django_db
def test_somebody_already_reminded_is_skipped_and_the_rest_are_counted(dated, alice, logged):
    _on(30)
    User.objects.create_user(username="bob", email="bob@example.test")
    User.objects.create_user(username="carol", email="carol@example.test")

    assert _on(20) == 2
    assert ("second_factor.reminded", 2) in [(line["event"], line.get("sent")) for line in logged]


@pytest.mark.django_db
def test_a_notice_of_another_kind_is_no_reminder(dated, alice):
    snapshot = {"user": str(alice.pk), "date": START.isoformat()}
    write_notice("second_factor_reset", variant="covered", subject=None, snapshot=snapshot, partition=None)

    assert _on(30) == 1


@pytest.mark.django_db
def test_a_moved_date_reminds_afresh(settings, dated, alice):
    _on(30)
    settings.MFA_REQUIRED_FROM = "2030-07-10"

    assert remind_of_second_factor(today=datetime.date(2030, 5, 11)) == 1


@pytest.mark.django_db
@pytest.mark.parametrize("required_from", ["", "2030-06-10"])
def test_nothing_goes_without_a_date_or_once_it_has_come(settings, alice, required_from):
    settings.MFA_REQUIRED = "everyone"
    settings.MFA_REQUIRED_FROM = required_from

    assert remind_of_second_factor(today=START) is NOTHING_DONE
    assert not Notice.objects.exists()


@pytest.mark.django_db
def test_without_a_day_given_it_counts_from_today(settings, alice):
    settings.MFA_REQUIRED = "everyone"
    settings.MFA_REQUIRED_FROM = (timezone.localdate() + datetime.timedelta(days=30)).isoformat()

    assert remind_of_second_factor() == 1


@pytest.mark.django_db
def test_a_reminder_reaches_the_inbox_and_the_mailbox_saying_the_date(dated, alice):
    _on(7)

    deliver_waiting_notices()

    (item,) = InboxItem.objects.filter(kind__name="second_factor_reminder")
    said = rendered(text_of(item.kind.name).message, item.payload["data"], item.variant)
    assert said == "In a week, from 2030-06-10, two-factor authentication will be required for your account."
    (sent,) = mail.outbox
    assert (sent.to, sent.subject) == ([alice.email], "Two-factor authentication will be required")
    assert "In a week, from 2030-06-10" in sent.body


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("enabled", "required_from", "declared"),
    [(True, "2030-06-10", True), (True, "", False), (False, "2030-06-10", False)],
)
def test_the_reminders_are_scheduled_only_while_there_is_a_date_to_remind_of(
    monkeypatch, settings, enabled, required_from, declared
):
    settings.MFA_ENABLED = enabled
    settings.MFA_REQUIRED_FROM = required_from

    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

    assert ("remind_of_second_factor" in declared_tasks()) is declared
