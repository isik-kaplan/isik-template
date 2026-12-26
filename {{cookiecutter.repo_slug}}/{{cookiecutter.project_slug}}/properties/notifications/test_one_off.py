"""Whoever an announcement is for, each of them is told once, and nobody else is."""

import time

import pytest
from allauth.account.models import EmailAddress
from allauth.mfa.models import Authenticator
from django.db import transaction
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.permissions.rows import rows_named
from rest_framework.exceptions import ValidationError

from apps.common.links import api_path
from apps.notifications import one_off
from apps.notifications.models import Notice, OneOffNotice
from apps.notifications.tasks import send_one_off_notices
from apps.users.models.label import Label
from apps.users.models.user import User
from apps.users.people_filters import PEOPLE_FIELDS, PEOPLE_FILTERS
from apps.users.permissions import Permission
from conftest import give_authentication_records, versioned


pytestmark = pytest.mark.django_db

NOTICES = api_path("notifications:one-off-notices-list")
FILTERS = {"search", *PEOPLE_FIELDS, *PEOPLE_FILTERS}
SLUGS = ("partner", "press")
PERSON = st.fixed_dictionaries(
    {
        "is_active": st.booleans(),
        "email_confirmed": st.booleans(),
        "second_factor": st.booleans(),
        "labels": st.sets(st.sampled_from(SLUGS)),
    }
)
ADA = {"is_active": True, "email_confirmed": True, "second_factor": True, "labels": set(SLUGS)}
BEA = {**ADA, "second_factor": False, "labels": set()}
CHANNELS = st.lists(st.sampled_from(["inbox", "email", "webhook", "pigeon"]), max_size=3)
PLAIN = {"channels": ["inbox"], "forced": False, "marketing": False}


def _make(people):
    labels = {slug: Label.objects.create(slug=slug, name=slug) for slug in SLUGS}
    made = {}
    for at, traits in enumerate(people):
        person = User.objects.create_user(email=f"p{at}@example.test", is_active=traits["is_active"])
        EmailAddress.objects.create(user=person, email=person.email, primary=True, verified=traits["email_confirmed"])
        if traits["second_factor"]:
            Authenticator.objects.create(user=person, type=Authenticator.Type.TOTP, data={})
        person.labels.add(*(labels[slug] for slug in traits["labels"]))
        made[str(person.pk)] = traits
    return made


def _said_to():
    return sorted(Notice.objects.values_list("snapshot__user", flat=True))


@given(
    people=st.lists(PERSON, max_size=5),
    labels=st.sets(st.sampled_from(SLUGS)),
    second_factor=st.sampled_from([None, True, False]),
    at_once=st.integers(1, 3),
)
@example(people=[ADA, BEA, ADA], labels=set(SLUGS), second_factor=None, at_once=1)
@example(people=[ADA, BEA, {**BEA, "is_active": False}], labels=set(), second_factor=False, at_once=2)
def test_everybody_it_is_for_is_told_once_however_it_is_batched(people, labels, second_factor, at_once):
    with transaction.atomic():
        made = _make(people)
        audience = {"email_confirmed": ["true"]}
        if labels:
            audience["labels"] = sorted(labels)
        if second_factor is not None:
            audience["second_factor"] = [str(second_factor).lower()]
        sent = one_off.announce("Hello", "All", channels=["inbox"], audience=audience)
        # A batch for each of them, and one that finds nobody left.
        for _batch in range(len(people) + 1):
            one_off.send_a_batch(sent.pk, at_once)
        sent.refresh_from_db()

        expected = sorted(
            pk
            for pk, traits in made.items()
            if traits["is_active"]
            and traits["email_confirmed"]
            and (not labels or traits["labels"] & labels)
            and second_factor in (None, traits["second_factor"])
        )
        assert _said_to() == expected
        assert (sent.status, sent.reached) == (OneOffNotice.Status.SENT, len(expected))
        transaction.set_rollback(True)


def test_a_batch_another_run_holds_is_left_to_it(monkeypatch):
    sent = one_off.announce("Hello", "All", channels=["inbox"])
    monkeypatch.setattr("apps.notifications.tasks.send_a_batch", lambda pk, at_once: None)
    send_one_off_notices()
    sent.refresh_from_db()
    assert sent.status == OneOffNotice.Status.SENDING


@given(calls=st.lists(st.tuples(st.integers(0, 1), st.sampled_from(["first-order", "first-year"])), max_size=6))
@example(calls=[(0, "first-order"), (0, "first-order"), (1, "first-order")])
def test_code_tells_each_person_each_thing_once(calls):
    with transaction.atomic():
        people = [User.objects.create_user(email=f"p{at}@example.test") for at in range(2)]
        told = [(at, key) for at, key in calls if one_off.tell_once(people[at], key, "Hi", "You.", channels=["inbox"])]
        assert told == list(dict.fromkeys(calls))
        assert _said_to() == sorted(str(people[at].pk) for at, _key in told)
        transaction.set_rollback(True)


@given(channels=CHANNELS, forced=st.booleans(), marketing=st.booleans())
@example(channels=["inbox"], forced=True, marketing=True)
@example(channels=["inbox"], forced=False, marketing=True)
@example(channels=["pigeon"], forced=False, marketing=False)
def test_code_says_nothing_that_may_not_be_said(channels, forced, marketing):
    with transaction.atomic():
        _make([ADA])
        may = bool(channels) and set(channels) <= set(one_off.one_off_channels()) and not (forced and marketing)
        try:
            said = one_off.announce("Hello", "All", channels=channels, forced=forced, marketing=marketing)
        except ValueError:
            assert not may
        else:
            assert may
            assert (set(said.channels), str(said)) == (set(channels), "Hello")
            send_one_off_notices()
        assert OneOffNotice.objects.exists() == may
        # Marketing, which nobody here asked for, is still written to each: their settings hold it back.
        assert len(_said_to()) == (1 if may else 0)
        transaction.set_rollback(True)


@given(name=st.sampled_from(sorted(FILTERS)) | st.text(max_size=8), value=st.text(max_size=8))
@example(name="labels", value="gone")
@example(name="lables", value="partner")
@example(name="search", value="p0")
@example(name="search", value="\x00")
@example(name="email_confirmed", value="\x00")
@example(name="is_staff", value="true")
def test_a_filter_narrows_or_is_refused(name, value):
    with transaction.atomic():
        try:
            one_off.announce("Hello", "All", channels=["inbox"], audience={name: [value]})
        except ValidationError:
            assert not OneOffNotice.objects.exists()
        else:
            assert name in FILTERS
        transaction.set_rollback(True)


@given(
    may_force=st.booleans(),
    asked=st.fixed_dictionaries(
        {"channels": CHANNELS, "forced": st.booleans(), "marketing": st.booleans()},
        optional={"audience": st.sampled_from([{}, {"labels": ["gone"]}, {"is_staff": ["true"]}])},
    ),
)
@example(may_force=True, asked={**PLAIN, "forced": True})
@example(may_force=False, asked={**PLAIN, "forced": True})
@example(may_force=True, asked={**PLAIN, "forced": True, "marketing": True})
@example(may_force=False, asked={**PLAIN, "channels": ["pigeon"]})
@example(may_force=False, asked={**PLAIN, "channels": ["webhook"]})
@example(may_force=False, asked={**PLAIN, "channels": ["push"]})
def test_staff_draft_only_what_they_may(client, may_force, asked):
    with transaction.atomic():
        _sign_in_staff(client, may_force=may_force)
        audience = asked.get("audience", {})
        readable = audience != {"labels": ["gone"]}
        reach = client.post(f"{NOTICES}reach/", {"audience": audience}, content_type="application/json")
        assert reach.status_code == (200 if readable else 400)

        written = client.post(NOTICES, {"title": "Hi", "body": "All.", **asked}, content_type="application/json")
        may = (
            readable
            and bool(asked["channels"])
            and set(asked["channels"]) <= set(one_off.one_off_channels())
            and not (asked["forced"] and (asked["marketing"] or not may_force))
        )
        assert written.status_code == (201 if may else 400), written.content
        assert OneOffNotice.objects.exists() == may
        transaction.set_rollback(True)


@given(
    may_force=st.booleans(),
    forced=st.booleans(),
    channel=st.sampled_from(["inbox", "gone"]),
    status=st.sampled_from(OneOffNotice.Status.values),
)
@example(may_force=False, forced=False, channel="inbox", status="draft")
@example(may_force=False, forced=True, channel="inbox", status="draft")
@example(may_force=False, forced=False, channel="gone", status="draft")
@example(may_force=False, forced=False, channel="inbox", status="sent")
def test_staff_send_only_a_draft_they_may_send_and_change_nothing_sent(client, may_force, forced, channel, status):
    with transaction.atomic():
        _sign_in_staff(client, may_force=may_force)
        row = OneOffNotice.objects.create(title="Hi", body="All.", channels=[channel], forced=forced, status=status)
        detail = api_path("notifications:one-off-notices-detail", row.pk)
        is_draft = status == OneOffNotice.Status.DRAFT

        changed = client.patch(detail, {"title": "Hey"}, content_type="application/json", headers=versioned(row))
        assert changed.status_code == (200 if is_draft else 400)

        send = api_path("notifications:one-off-notices-send", row.pk)
        sent = client.post(send, content_type="application/json", headers=versioned(row))
        if not is_draft:
            assert sent.status_code == 400
        elif forced and not may_force:
            assert sent.status_code == 403
        else:
            assert sent.status_code == (200 if channel == "inbox" else 400)

        row.refresh_from_db()
        deleted = client.delete(detail, headers=versioned(row))
        assert deleted.status_code == (204 if row.status == OneOffNotice.Status.DRAFT else 400)
        transaction.set_rollback(True)


def _sign_in_staff(client, *, may_force):
    person = User.objects.create_user(email="staff@example.test", is_staff=True)
    names = [Permission.NOTIFICATIONS_SEND_ONE_OFF_NOTICE]
    if may_force:
        names.append(Permission.NOTIFICATIONS_FORCE_ONE_OFF_NOTICE)
    person.user_permissions.add(*rows_named([str(name) for name in names]))
    client.force_login(person)
    session = client.session
    give_authentication_records(session, person, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()
