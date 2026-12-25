import pytest
from django.contrib.auth.models import Permission as PermissionRow
from isik.django.apps.notifications.kinds import kinds, raise_notice, text_of
from isik.django.apps.notifications.sync import mirror_kinds

from apps.common.links import api_path
from apps.notifications.kinds import ACCOUNT_CHANGED
from apps.notifications.models import InboxItem, NoticeKindPolicy
from apps.users.permissions import Permission
from conftest import deliver_waiting_notices


POLICIES = api_path("notifications:notice-kind-policies-list")


def test_staff_read_every_kind_with_its_channels_and_text(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()

    rows = client.get(POLICIES).json()

    assert [row["name"] for row in rows] == sorted(NoticeKindPolicy.objects.values_list("name", flat=True))
    changed = next(row for row in rows if row["name"] == "account_changed")
    assert (changed["label"], changed["description"]) == (
        "Changes to your account, in your inbox",
        "Password, email, two-factor and sign-in provider changes.",
    )
    assert set(changed["channels"]) >= {"inbox"}


def test_a_kind_its_declaration_no_longer_names_reads_as_its_name(client, signed_in):
    signed_in.is_superuser = True
    signed_in.save()
    NoticeKindPolicy.objects.create(name="retired_kind", channels={}, scope="single", source="trigger", variants=[])

    row = next(row for row in client.get(POLICIES).json() if row["name"] == "retired_kind")

    assert (row["label"], row["description"]) == ("retired_kind", "")


def test_somebody_not_staff_reads_none(client, signed_in):
    assert client.get(POLICIES).status_code == 403


def test_a_recorded_sign_in_mail_reads_by_a_name_with_its_template_beside_it(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()

    mail = next(row for row in client.get(POLICIES).json() if row["name"] == "mail_password_reset_key")

    assert (mail["label"], mail["description"], mail["source"]) == (
        "Password reset link",
        "account/email/password_reset_key",
        "recorded",
    )


def test_staff_read_what_changed_on_a_kind_newest_first(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()
    kind = NoticeKindPolicy.objects.get(name="account_changed")
    kind.channels = {**kind.channels, "inbox": "never"}
    kind.save()

    events = client.get(api_path("notifications:notice-kind-policies-history", kind.pk)).json()

    assert events[0]["action"] == "update"
    assert events[0]["changes"]["channels"][1]["inbox"] == "never"


EVERY_POLICY = ["mandatory", "default_on", "default_off", "never"]


def _change(client, name, **asked):
    kind = NoticeKindPolicy.objects.get(name=name)
    return client.post(
        api_path("notifications:notice-kind-policies-channel", kind.pk), asked, content_type="application/json"
    )


@pytest.fixture
def manager(signed_in):
    signed_in.user_permissions.add(PermissionRow.objects.get(codename=Permission.NOTIFICATIONS_MANAGE_NOTICE_POLICY))
    return signed_in


def test_each_kind_says_what_staff_may_change_and_what_the_code_says(client, manager):
    rows = {row["name"]: row["changeable"] for row in client.get(POLICIES).json()}

    assert rows["account_changed"][0] == {
        "channel": "inbox",
        "policy": "default_on",
        "declared": "default_on",
        "allowed": EVERY_POLICY,
    }
    assert "email" not in {each["channel"] for each in rows["account_changed"]}
    assert (rows["signed_out_by_policy"], rows["mail_password_reset_key"]) == ([], [])


def test_the_permission_changes_a_channel_and_puts_it_back(client, manager):
    changed = _change(client, "account_changed", channel="inbox", policy="never")

    assert changed.status_code == 200
    assert changed.json()["channels"]["inbox"] == "never"
    (inbox, *_others) = changed.json()["changeable"]
    assert (inbox["policy"], inbox["declared"]) == ("never", "default_on")

    # A deploy mirrors the declarations again, and keeps what staff chose.
    mirror_kinds()
    assert NoticeKindPolicy.objects.get(name="account_changed").channels["inbox"] == "never"

    back = _change(client, "account_changed", channel="inbox", policy=None)
    assert (back.status_code, back.json()["channels"]["inbox"]) == (200, "default_on")
    assert NoticeKindPolicy.objects.get(name="account_changed").admin_channels == {}


@pytest.mark.parametrize(("policy", "reached"), [("never", 0), ("default_off", 0), ("default_on", 1), ("mandatory", 1)])
def test_who_is_told_from_then_on_is_what_staff_chose(client, manager, policy, reached):
    _change(client, "account_changed", channel="inbox", policy=policy)

    raise_notice(ACCOUNT_CHANGED, variant="password_changed", snapshot={"user": str(manager.pk)})
    deliver_waiting_notices()

    assert InboxItem.objects.filter(user=manager).count() == reached


def test_a_change_is_in_the_kinds_history_with_who_made_it(client, manager):
    _change(client, "account_changed", channel="inbox", policy="mandatory")

    kind = NoticeKindPolicy.objects.get(name="account_changed")
    manager.is_staff = True
    manager.save()
    event = client.get(api_path("notifications:notice-kind-policies-history", kind.pk)).json()[0]
    (before, after) = event["changes"]["channels"]
    assert (before["inbox"], after["inbox"], event["actor_id"]) == ("default_on", "mandatory", str(manager.pk))


@pytest.mark.parametrize(
    ("name", "asked", "code"),
    [
        ("signed_out_by_policy", {"channel": "inbox", "policy": "never"}, "channel_locked"),
        ("account_changed", {"channel": "email", "policy": "never"}, "channel_locked"),
        ("account_changed", {"channel": "pigeon", "policy": "never"}, "channel_locked"),
        ("account_changed", {"channel": "inbox", "policy": "sometimes"}, "invalid_choice"),
        ("account_changed", {"channel": "inbox"}, "required"),
        ("account_changed", {"channel": "x" * 51, "policy": "never"}, "max_length"),
    ],
)
def test_what_the_declaration_does_not_allow_is_refused(client, manager, name, asked, code):
    before = NoticeKindPolicy.objects.get(name=name).channels

    answer = _change(client, name, **asked)

    assert answer.status_code == 400
    assert code in answer.content.decode()
    assert NoticeKindPolicy.objects.get(name=name).channels == before


def test_staff_without_the_permission_see_the_kinds_and_change_none(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()

    assert client.get(POLICIES).status_code == 200
    assert _change(client, "account_changed", channel="inbox", policy="never").status_code == 403


def test_a_refusal_says_which_kind_and_channel_it_is_about(client, manager):
    answer = _change(client, "signed_out_by_policy", channel="inbox", policy="never")

    message = "Staff can't set signed_out_by_policy's policy on inbox."
    assert answer.json() == {"policy": [{"message": message, "code": "channel_locked"}]}


def test_nobody_makes_a_kind_over_the_api(client, manager):
    answer = client.post(POLICIES, {"name": "mine"}, content_type="application/json")

    assert answer.status_code == 405
    assert 'Method \\"POST\\" not allowed.' in answer.content.decode()


def test_what_says_it_cannot_be_turned_off_is_never_staffs_to_change():
    """Its words would stop being true, and what it tells matters most when somebody would rather it didn't."""
    for kind in kinds().values():
        if "can't turn this off" in str(text_of(kind.name).description):
            assert not kind.admin_may_set, kind.name
