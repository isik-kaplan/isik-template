"""Somebody's inbox is theirs alone, says who acted without naming them, and is marked read by its owner."""

import pghistory
import pytest
{%- if cookiecutter.people_export != "excluded" %}
from django.contrib.auth.models import Permission
{%- endif %}
from isik.django.apps.notifications.kinds import raise_notice

from apps.common.links import api_path
from apps.notifications import visible_kinds
from apps.notifications.kinds import ACCOUNT_CHANGED, INACTIVITY_WARNING, SIGNED_OUT_BY_POLICY
from apps.notifications.models import InboxItem
from apps.users.models.user import User
from conftest import deliver_waiting_notices


INBOX = api_path("notifications:inbox-list")
READ_ALL = api_path("notifications:inbox-read-all")
SUBSCRIPTIONS = api_path("notifications:subscriptions-list")
KINDS = api_path("notifications:kinds-list")


def _notice_for(user, actor=None):
    """A notice raised the way a request made by `actor` would, so it carries who acted."""
    with pghistory.context(**({"user": str(actor.pk)} if actor else {})):
        raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(user.pk)})
    deliver_waiting_notices()


@pytest.mark.django_db
def test_the_inbox_holds_only_its_owners_notifications(client, signed_in):
    _notice_for(signed_in)
    _notice_for(User.objects.create_user(username="bob", email="bob@example.test"))

    items = client.get(INBOX).json()["results"]

    assert [(item["kind"], item["topic"]) for item in items] == [("account_changed", "security")]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("who", "expected"), [("owner", "self"), ("staff", "staff"), ("someone", "other"), (None, None)]
)
def test_it_says_who_acted_without_saying_who_they_are(client, signed_in, who, expected):
    actors = {
        "owner": signed_in,
        "staff": User.objects.create_user(username="admin", email="admin@example.test", is_staff=True),
        "someone": User.objects.create_user(username="carol", email="carol@example.test"),
        None: None,
    }
    _notice_for(signed_in, actors[who])

    (item,) = client.get(INBOX).json()["results"]

    assert item["actor"] == expected
    assert "actor_id" not in item


@pytest.mark.django_db
def test_reading_one_or_all_marks_them_and_unread_lists_what_is_left(client, signed_in):
    _notice_for(signed_in)
    _notice_for(signed_in)
    first, second = InboxItem.objects.filter(user=signed_in)

    assert client.post(api_path("notifications:inbox-read", first.pk)).status_code == 200
    assert [item["id"] for item in client.get(INBOX, {"unread": "true"}).json()["results"]] == [str(second.pk)]
    assert client.post(READ_ALL).json() == {"marked": 1}
    assert client.get(INBOX, {"unread": "true"}).json()["results"] == []


@pytest.mark.django_db
def test_kinds_list_only_theirs_and_marking_all_read_ignores_them(client, signed_in):
    _notice_for(signed_in)
    (item,) = InboxItem.objects.filter(user=signed_in)
    kind = item.kind.name

    def listed(*kinds):
        return [row["id"] for row in client.get(INBOX, {"kind": kinds}).json()["results"]]

    assert listed(kind) == listed(kind, "data_export_ready") == listed() == [str(item.pk)]
    assert listed("another_kind") == []
    assert client.post(f"{READ_ALL}?kind=another_kind").json() == {"marked": 1}


@pytest.mark.django_db
def test_somebody_else_cannot_mark_an_item_read(client, signed_in):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    _notice_for(bob)
    (item,) = InboxItem.objects.filter(user=bob)

    assert client.post(api_path("notifications:inbox-read", item.pk)).status_code == 404
    item.refresh_from_db()
    assert item.read_at is None


@pytest.mark.django_db
def test_an_item_reads_as_a_sentence_from_its_own_data(client, signed_in):
    _notice_for(signed_in)
    raise_notice(SIGNED_OUT_BY_POLICY, snapshot={"user": str(signed_in.pk)})
    deliver_waiting_notices()

    messages = {item["kind"]: item["message"] for item in client.get(INBOX).json()["results"]}

    assert messages == {
        "account_changed": "Your password was changed.",
        "signed_out_by_policy": "Signing in is restricted for the moment, so you were signed out.",
    }


def _may_change(entry):
    """Whether the person chooses on any channel the kind is sent on."""
    return any(channel["may_change"] for channel in entry["channels"].values())


@pytest.mark.django_db
def test_every_kind_but_allauths_own_mail_is_listed_and_only_some_may_be_turned_off(client, signed_in, settings):
{%- if cookiecutter.oauth_provider != "excluded" %}
    settings.OAUTH_PROVIDER_MODE = "approval"
{%- endif %}
    kinds = {entry["kind"]: _may_change(entry) for entry in client.get(KINDS).json()}

    assert {kind for kind, may_change in kinds.items() if may_change} == {
        "account_changed",
{%- if cookiecutter.oauth_provider != "excluded" %}
        "application_reviewed",
{%- endif %}
        "one_off",
        "one_off_marketing",
{%- if cookiecutter.billing != "excluded" %}
        "subscription_changed",
        "subscription_renewed",
        "subscription_updated",
        "trial_ending",
{%- endif %}
    }
    assert not any(kind.startswith("mail_") for kind in kinds)
    assert "notification_settings_forced" in kinds
    assert "application_taken_down" not in kinds
    assert "one_off_forced" not in kinds
{%- if cookiecutter.people_export != "excluded" %}


@pytest.mark.django_db
def test_the_export_notice_is_offered_to_whoever_may_export_people_while_anybody_may(client, signed_in, settings):
    def offered():
        return {entry["kind"]: _may_change(entry) for entry in client.get(KINDS).json()}

    settings.PEOPLE_EXPORT = True
    assert "people_export" not in offered()
    signed_in.user_permissions.add(Permission.objects.get(codename="users:export:people"))
    assert offered()["people_export"] is True
    settings.PEOPLE_EXPORT = False
    assert "people_export" not in offered()
{%- endif %}


@pytest.mark.django_db
def test_the_warning_of_an_unused_account_is_offered_while_those_are_deleted(client, signed_in, monkeypatch):
    for deleting in (True, False):
        monkeypatch.setattr(visible_kinds, "delete_inactive", lambda now=deleting: now)
        assert (str(INACTIVITY_WARNING) in {entry["kind"] for entry in client.get(KINDS).json()}) is deleting


@pytest.mark.django_db
def test_turning_a_kind_off_keeps_it_out_of_the_inbox(client, signed_in):
    response = client.post(
        SUBSCRIPTIONS, {"kind": "account_changed", "enabled": False}, content_type="application/json"
    )

    assert response.status_code == 201
    raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(signed_in.pk)})
    deliver_waiting_notices()
    assert not InboxItem.objects.filter(user=signed_in).exists()


@pytest.mark.django_db
def test_a_mandatory_kind_cannot_be_turned_off(client, signed_in):
    response = client.post(
        SUBSCRIPTIONS, {"kind": "signed_out_by_policy", "enabled": False}, content_type="application/json"
    )

    assert (response.status_code, response.json()["code"]) == (409, "kind_mandatory")
{%- if cookiecutter.oauth_provider != "excluded" %}


@pytest.mark.django_db
def test_a_reviewer_may_choose_whether_to_hear_of_applications_taken_down(client, signed_in, settings):
    settings.OAUTH_PROVIDER_MODE = "approval"
    signed_in.is_superuser = True
    signed_in.save()

    kinds = {entry["kind"]: _may_change(entry) for entry in client.get(KINDS).json()}

    assert kinds["application_taken_down"] is True


@pytest.mark.django_db
@pytest.mark.parametrize("superuser", [False, True])
def test_nobody_is_offered_application_kinds_without_applications(client, signed_in, settings, superuser):
    settings.OAUTH_PROVIDER_MODE = "off"
    signed_in.is_superuser = superuser
    signed_in.save()

    kinds = {entry["kind"] for entry in client.get(KINDS).json()}

    assert "account_changed" in kinds
    assert not kinds & {"application_reviewed", "application_taken_down"}
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
def test_nobody_is_offered_the_tokens_kinds_while_tokens_are_off(client, signed_in, personal_access_tokens_off):
    kinds = {entry["kind"] for entry in client.get(KINDS).json()}

    assert "account_changed" in kinds
    assert not kinds & {"token_created", "token_revoked"}
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}


@pytest.mark.django_db
def test_nobody_is_offered_the_subscription_kinds_while_billing_is_off(client, signed_in, billing_off):
    kinds = {entry["kind"] for entry in client.get(KINDS).json()}

    assert "account_changed" in kinds
    assert not kinds & {"subscription_changed", "subscription_renewed", "subscription_updated", "trial_ending"}
{%- endif %}
