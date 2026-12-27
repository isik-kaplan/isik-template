from django.utils import timezone

from apps.common.links import api_path
from apps.impersonation.models.support_session import SupportSession
from apps.users.models.user import User


LIST = api_path("users:support-sessions-list")


def test_staff_review_every_support_session_newest_first(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()
    bob = User.objects.create_user(username="bob", email="bob@example.test", password="x")
    SupportSession.objects.create(user=bob, impersonator=signed_in, impersonator_label="Sam")
    SupportSession.objects.create(user=bob, impersonator=signed_in, impersonator_label="Sam")

    rows = client.get(LIST).json()["results"]

    assert [(row["person"], row["impersonator_label"]) for row in rows] == [("bob@example.test", "Sam")] * 2
    assert rows[0]["created_at"] >= rows[1]["created_at"]


def test_a_superuser_reads_them_without_being_staff(client, signed_in):
    signed_in.is_superuser = True
    signed_in.save()
    assert client.get(LIST).status_code == 200


def test_somebody_not_staff_reads_none(client, signed_in):
    assert client.get(LIST).status_code == 403


def test_staff_read_when_a_support_session_began_and_ended(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()
    bob = User.objects.create_user(username="bob", email="bob@example.test", password="x")
    session = SupportSession.objects.create(user=bob, impersonator=signed_in, impersonator_label="Sam")
    session.ended_at = timezone.now()
    session.save()

    events = client.get(api_path("users:support-sessions-history", session.pk)).json()["results"]

    assert [event["action"] for event in events] == ["update", "insert"]
    assert events[0]["changes"]["ended_at"][0] is None
