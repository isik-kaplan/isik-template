from apps.common.links import api_path
from apps.notifications.models import NoticeKindPolicy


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
