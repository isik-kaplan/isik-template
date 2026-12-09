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
