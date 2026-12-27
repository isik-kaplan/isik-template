from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from allauth.account.models import EmailAddress
from django.core.exceptions import ValidationError as Invalid
from django.db import IntegrityError, connection, transaction
from django.utils import timezone
from isik.django.apps.notifications.channels import Channel, get_channel
from isik.django.apps.notifications.pipeline import fan_out
from isik.django.apps.tasks.declarations import NOTHING_DONE
from rest_framework.exceptions import ValidationError

from apps.notifications import one_off
from apps.notifications.models import Delivery, Device, Notice, NoticeKindPolicy, OneOffNotice, Subscription
from apps.notifications.tasks import send_one_off_notices
from apps.users.models.label import Label
from apps.users.models.user import User


pytestmark = pytest.mark.django_db


def _person(name, *, confirmed=True, **fields):
    person = User.objects.create_user(email=f"{name}@example.test", **fields)
    EmailAddress.objects.create(user=person, email=person.email, primary=True, verified=confirmed)
    return person


def _told():
    """{the address told: the channels it went out on}, once delivered."""
    fan_out()
    told = {}
    for delivery in Delivery.objects.select_related("notice"):
        person = User.objects.get(pk=delivery.notice.snapshot["user"])
        told.setdefault(person.email.split("@")[0], set()).add(delivery.channel)
    return told


def test_everybody_with_an_open_confirmed_account_is_told_on_the_channels_named():
    _person("ada")
    _person("closed", is_active=False)
    _person("stranger", confirmed=False)
    sent = one_off.announce("Down on Sunday", "From 10:00.", channels=["inbox"])
    _person("late")
    send_one_off_notices()
    sent.refresh_from_db()
    assert (sent.status, sent.reached) == (OneOffNotice.Status.SENT, 1)
    assert _told() == {"ada": {"inbox"}}
    assert str(sent) == "Down on Sunday"


def test_an_audience_is_the_people_pages_filters_and_its_search():
    partner, press = (Label.objects.create(slug=slug, name=slug) for slug in ("partner", "press"))
    _person("ada").labels.add(partner, press)
    _person("bea").labels.add(partner)
    _person("cem")
    at = timezone.now()
    either = {"labels": ["partner", "press"]}
    assert one_off.people_for(either, at).distinct().count() == 2
    assert [each.email for each in one_off.people_for({**either, "labels_match": ["all"]}, at)] == ["ada@example.test"]
    assert [each.email for each in one_off.people_for({"search": ["cem"]}, at)] == ["cem@example.test"]


@pytest.mark.parametrize(
    "audience",
    [
        {"labels": ["gone"]},
        {"lables": ["partner"]},
        {"joined_from": ["soon"]},
        {"email_confirmed": ["maybe"]},
        {"email_confirmed": ["\x00"]},
        {"is_staff": ["true"], "language": [""]},
        {"search": [" "]},
        {"search": ["\x00"]},
    ],
)
def test_a_filter_it_cant_read_is_refused_rather_than_meaning_everybody(audience):
    _person("ada")
    with pytest.raises(ValidationError):
        one_off.announce("Hello", "Everybody?", channels=["inbox"], audience=audience)
    assert not OneOffNotice.objects.exists()


def test_batches_go_on_where_the_last_stopped_and_tell_nobody_twice():
    label = Label.objects.create(slug="partner", name="Partner")
    other = Label.objects.create(slug="press", name="Press")
    for name in ("ada", "bea", "cem"):
        _person(name).labels.add(label, other)
    _person("unlabelled")
    sent = one_off.announce("Hello", "All", channels=["inbox"], audience={"labels": ["partner", "press"]})
    # Of the two on their way, only the one asked for.
    other_notice = one_off.announce("Later", "All", channels=["inbox"])
    batches = [one_off.send_a_batch(sent.pk, 2) for _run in range(3)]
    assert batches.pop() is None
    reached = [(batch.reached, batch.status) for batch in batches]
    assert reached == [(2, OneOffNotice.Status.SENDING), (3, OneOffNotice.Status.SENT)]
    assert Notice.objects.values("snapshot__user").distinct().count() == Notice.objects.count() == 3
    other_notice.refresh_from_db()
    assert other_notice.reached == 0
    assert {(notice.snapshot["title"], notice.snapshot["body"]) for notice in Notice.objects.all()} == {
        ("Hello", "All")
    }


def _turn(person, kind, *, on):
    Subscription.objects.create(user=person, kind=NoticeKindPolicy.objects.get(name=kind), enabled=on)


def test_one_another_run_is_writing_is_left_to_it(monkeypatch):
    _person("ada")
    sent = one_off.announce("Hello", "All", channels=["inbox"])
    monkeypatch.setattr("apps.notifications.tasks.send_a_batch", lambda pk, at_once: None)
    send_one_off_notices()
    sent.refresh_from_db()
    assert (sent.status, sent.reached) == (OneOffNotice.Status.SENDING, 0)


@pytest.mark.django_db(transaction=True)
def test_a_second_run_does_not_wait_for_the_first():
    sent = one_off.announce("Hello", "All", channels=["inbox"])

    def elsewhere():
        try:
            return one_off.send_a_batch(sent.pk, 2)
        finally:
            connection.close()

    with ThreadPoolExecutor(1) as pool, transaction.atomic():
        OneOffNotice.objects.select_for_update().get(pk=sent.pk)
        assert pool.submit(elsewhere).result(timeout=10) is None


def test_each_batch_is_logged(logged, monkeypatch):
    monkeypatch.setattr("apps.notifications.tasks.AT_ONCE", 1)
    _person("ada")
    sent = one_off.announce("Hello", "All", channels=["inbox"])
    send_one_off_notices()
    send_one_off_notices()
    lines = [line for line in logged if line["event"] == "notifications.one_off_sent"]
    assert [(line["notice"], line["reached"], line["finished"]) for line in lines] == [
        (str(sent.pk), 1, False),
        (str(sent.pk), 1, True),
    ]


def test_it_answers_how_many_batches_went_out():
    _person("ada")
    assert send_one_off_notices() is NOTHING_DONE
    one_off.announce("One", "All", channels=["inbox"])
    one_off.announce("Two", "All", channels=["inbox"])
    assert send_one_off_notices() == 2


def test_turning_announcements_off_holds_unless_the_notice_is_forced():
    _turn(_person("ada"), "one_off", on=False)
    one_off.announce("Hello", "Optional", channels=["inbox", "email"])
    send_one_off_notices()
    assert _told() == {}
    one_off.announce("Hello", "Important", channels=["inbox", "email"], forced=True)
    send_one_off_notices()
    assert _told() == {"ada": {"inbox", "email"}}


def test_marketing_reaches_only_who_asked_for_it():
    _person("ada")
    _turn(_person("bea"), "one_off_marketing", on=True)
    one_off.announce("Sale", "Half price", channels=["email"], marketing=True)
    send_one_off_notices()
    assert _told() == {"bea": {"email"}}


def test_marketing_is_never_forced_in_code_or_in_the_database():
    with pytest.raises(ValueError, match=r"^Marketing is never forced on somebody\.$"):
        one_off.announce("Sale", "Half price", channels=["email"], forced=True, marketing=True)
    with pytest.raises((IntegrityError, Invalid)), transaction.atomic():
        OneOffNotice.objects.create(title="Sale", body="Half", channels=["email"], forced=True, marketing=True)


@pytest.mark.parametrize("channels", [[], ["webhook"], ["inbox", "pigeon"]])
def test_a_channel_that_reaches_no_person_is_refused(channels):
    with pytest.raises(ValueError, match="goes out on some of"):
        one_off.announce("Hello", "All", channels=channels)


def test_a_phone_is_pushed_to_only_when_push_was_named():
    ada = _person("ada")
    device = Device.objects.create(user=ada, platform="apns", token="t", environment="sandbox", app_id="")
    push = get_channel(Channel.PUSH)

    def targets(**snapshot):
        return [each.key for each in push.targets(Notice(snapshot=snapshot), None, [ada])]

    assert targets(one_off_channels=["inbox"]) == []
    assert targets(one_off_channels=["push"]) == targets() == [f"device:{device.pk}"]


def test_code_tells_a_person_each_thing_once():
    ada, bea = _person("ada"), _person("bea")
    said = ("first-order", "Your first order", "Thank you.")
    assert [one_off.tell_once(each, *said, channels=["inbox"]) for each in (ada, ada, bea)] == [True, False, True]
    assert one_off.tell_once(ada, "first-year", "A year", "Already.", channels=["inbox"]) is True
    assert _told() == {"ada": {"inbox"}, "bea": {"inbox"}}
    said_once = Notice.objects.filter(snapshot__user=str(bea.pk)).get().snapshot
    assert (said_once["title"], said_once["body"]) == ("Your first order", "Thank you.")
    assert Notice.objects.count() == 3


@pytest.mark.parametrize(
    ("said", "kind"),
    [({}, "one_off"), ({"forced": True}, "one_off_forced"), ({"marketing": True}, "one_off_marketing")],
)
def test_code_tells_a_person_as_the_kind_it_says(said, kind):
    ada = _person("ada")
    one_off.tell_once(ada, "first-order", "Hello", "You.", channels=["inbox"], **said)
    assert Notice.objects.get().kind.name == kind
    with pytest.raises(ValueError, match="never forced"):
        one_off.tell_once(ada, "first-year", "Hello", "You.", channels=["inbox"], forced=True, marketing=True)


def test_a_notice_for_later_waits_for_nobody_made_since():
    _person("ada")
    assert one_off.people_for({}, timezone.now() - timedelta(days=1)).count() == 0
