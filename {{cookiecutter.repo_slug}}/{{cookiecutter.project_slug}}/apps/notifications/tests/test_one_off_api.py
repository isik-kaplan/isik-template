import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from isik.django.apps.permissions.rows import rows_named

from apps.common.links import api_path
from apps.notifications.models import OneOffNotice
from apps.users.models.label import Label
from apps.users.models.user import User
from apps.users.permissions import Permission
from conftest import versioned


pytestmark = pytest.mark.django_db
NOTICES = api_path("notifications:one-off-notices-list")
DRAFT = {"title": "Down on Sunday", "body": "From 10:00.", "channels": ["email", "inbox"]}


def _may(person, *permissions):
    person.user_permissions.add(*rows_named([str(each) for each in permissions]))


@pytest.fixture
def sender(signed_in):
    _may(signed_in, Permission.NOTIFICATIONS_SEND_ONE_OFF_NOTICE)
    return signed_in


def _write(client, asked):
    return client.post(NOTICES, asked, content_type="application/json")


def _send(client, one_off):
    path = api_path("notifications:one-off-notices-send", one_off.pk)
    return client.post(path, content_type="application/json", headers=versioned(one_off))


def _change(client, one_off, **asked):
    path = api_path("notifications:one-off-notices-detail", one_off.pk)
    return client.patch(path, asked, content_type="application/json", headers=versioned(one_off))


def _refusal(answer):
    assert answer.status_code == 400
    refused = answer.json()
    ((field, [said]),) = refused.items() if isinstance(refused, dict) else [(None, refused)]
    return field, said["message"]


def test_a_draft_is_written_then_sent_by_whoever_proves_who_they_are(client, sender, headless):
    written = _write(client, DRAFT)
    assert written.status_code == 201, written.json()
    assert (written.json()["channels"], written.json()["status"]) == (["inbox", "email"], "draft")
    one_off = OneOffNotice.objects.get()

    assert _send(client, one_off).json()["code"] == "reauthentication_required"
    headless.prove()
    sent = _send(client, one_off)
    assert (sent.status_code, sent.json()["status"]) == (200, "sending")
    one_off.refresh_from_db()
    assert (one_off.sent_by, one_off.sending_from is not None) == (sender, True)
    assert sent.json()["sent_by_label"]


def test_one_sent_is_frozen(client, sender, headless):
    one_off = OneOffNotice.objects.create(**DRAFT, status=OneOffNotice.Status.SENT)
    assert _refusal(_change(client, one_off, title="Changed")) == (
        "non_field_errors",
        "It has been sent, so it can't change.",
    )
    headless.prove()
    assert _refusal(_send(client, one_off)) == (None, "It has been sent already.")
    path = api_path("notifications:one-off-notices-detail", one_off.pk)
    refused = _refusal(client.delete(path, headers=versioned(one_off)))
    assert refused == (None, "It has been sent, so it stays.")
    assert client.get(path).json()["sent_by_label"] is None


def test_a_draft_may_be_changed_and_deleted(client, sender):
    one_off = OneOffNotice.objects.create(**DRAFT)
    assert _change(client, one_off, title="Down on Monday").json()["title"] == "Down on Monday"
    one_off.refresh_from_db()
    path = api_path("notifications:one-off-notices-detail", one_off.pk)
    assert client.delete(path, headers=versioned(one_off)).status_code == 204


def test_forcing_takes_a_permission_of_its_own_to_write_and_to_send(client, sender, headless):
    refused = _refusal(_write(client, {**DRAFT, "forced": True}))
    assert refused == ("forced", "You cannot force a notice on people.")
    one_off = OneOffNotice.objects.create(**DRAFT, forced=True)
    headless.prove()
    refused = _send(client, one_off)
    assert (refused.status_code, refused.json()["detail"]) == (403, "You cannot force a notice on people.")
    _may(sender, Permission.NOTIFICATIONS_FORCE_ONE_OFF_NOTICE)
    assert _write(client, {**DRAFT, "forced": True}).status_code == 201
    assert _send(client, one_off).status_code == 200


def test_marketing_is_never_forced_whichever_was_said_first(client, sender):
    _may(sender, Permission.NOTIFICATIONS_FORCE_ONE_OFF_NOTICE)
    refused = ("forced", "Marketing is never forced on somebody.")
    assert _refusal(_write(client, {**DRAFT, "forced": True, "marketing": True})) == refused
    forced = OneOffNotice.objects.create(**DRAFT, forced=True)
    assert _refusal(_change(client, forced, marketing=True)) == refused
    marketing = OneOffNotice.objects.create(**DRAFT, marketing=True)
    assert _refusal(_change(client, marketing, forced=True)) == refused
    # Neither said, neither meant.
    assert _write(client, {**DRAFT, "marketing": True}).status_code == 201


def test_staff_read_and_write_nothing_and_others_see_nothing(client, signed_in):
    assert client.get(NOTICES).status_code == 403
    signed_in.is_staff = True
    signed_in.save()
    assert client.get(NOTICES).status_code == 200
    assert _write(client, DRAFT).status_code == 403


@pytest.mark.parametrize(
    ("audience", "said"),
    [
        ({"labels": ["gone"]}, "Select a valid choice"),
        ({"nonsense": ["1"]}, "There is no such filter."),
        ({"is_staff": ["maybe"]}, "This is no value for it."),
        ({"is_staff": []}, "This list may not be empty."),
    ],
)
def test_an_audience_that_cant_be_read_is_refused(client, sender, audience, said):
    refused = _write(client, {**DRAFT, "audience": audience})
    assert refused.status_code == 400
    assert f'"message":"{said}' in refused.content.decode()
    reached = client.post(f"{NOTICES}reach/", {"audience": audience}, content_type="application/json")
    assert reached.status_code == 400


def test_a_label_or_channel_gone_since_stops_the_sending(client, sender, headless):
    headless.prove()
    label = Label.objects.create(slug="partner", name="Partner")
    labelled = OneOffNotice.objects.create(**DRAFT, audience={"labels": ["partner"]})
    label.delete()
    assert _send(client, labelled).status_code == 400
    pushed = OneOffNotice.objects.create(**{**DRAFT, "channels": ["gone"]})
    assert _refusal(_send(client, pushed)) == ("channels", "Notices don't go out there here.")
    assert not OneOffNotice.objects.exclude(status=OneOffNotice.Status.DRAFT).exists()


def test_a_channel_not_turned_on_here_is_refused(client, sender, monkeypatch):
    monkeypatch.setattr("apps.notifications.api.serializers.one_off_notice.one_off_channels", lambda: ["inbox"])
    assert _refusal(_write(client, DRAFT)) == ("channels", "Notices don't go out there here.")


def test_the_reach_is_counted_before_anything_is_saved(client, sender):
    def reach(**asked):
        return client.post(f"{NOTICES}reach/", asked, content_type="application/json").json()

    everybody = reach()
    assert everybody["people"] >= 1
    assert everybody["channels"][:2] == ["inbox", "email"]
    Label.objects.create(slug="partner", name="Partner")
    assert reach(audience={"labels": ["partner"]})["people"] == 0
    sender.labels.add(Label.objects.get())
    assert reach(audience={"labels": ["partner"]})["people"] == 1
    assert not OneOffNotice.objects.exists()


def test_the_list_costs_the_same_however_many_were_sent(client, sender, django_assert_num_queries):
    OneOffNotice.objects.create(**DRAFT, sent_by=sender)
    # The first request also fills caches.
    client.get(NOTICES)
    with CaptureQueriesContext(connection) as one:
        client.get(NOTICES)
    OneOffNotice.objects.create(**DRAFT, sent_by=User.objects.create_user(email="other@example.test"))
    with django_assert_num_queries(len(one)):
        rows = client.get(NOTICES).json()["results"]
    assert len(rows) == 2 and all(row["sent_by_label"] for row in rows)
