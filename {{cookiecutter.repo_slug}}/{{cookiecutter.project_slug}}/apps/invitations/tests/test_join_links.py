from datetime import timedelta

import pytest
from django.db import ProgrammingError
from django.utils import timezone

from apps.common.links import api_path
from apps.invitations.models import PublicInvitation, PublicInvitationRedemption
from apps.invitations.tests.conftest import a_link, holding
from apps.users.models.user import User
from apps.users.permissions import Permission


pytestmark = pytest.mark.django_db


LINKS = api_path("invitations:join-links-list")


def detail(link):
    return api_path("invitations:join-links-detail", link.pk)


@pytest.fixture
def maker(signed_in):
    signed_in.user_permissions.add(*holding(Permission.INVITATIONS_ISSUE_PUBLIC_INVITATION))
    return signed_in


def someone(name):
    return User.objects.create_user(username=name, email=f"{name}@example.test", password="x")


def test_a_new_link_is_answered_with_its_token_and_read_back_with_it(client, maker):
    made = client.post(LINKS, {"label": "Onboarding", "max_uses": 3}, content_type="application/json")

    assert made.status_code == 201
    token = made.json()["token"]
    (row,) = client.get(LINKS).json()["results"]
    assert (row["label"], row["token"], row["max_uses"], row["redemption_count"]) == ("Onboarding", token, 3, 0)


def test_a_link_needs_a_label_and_a_future_expiry(client, maker):
    past = (timezone.now() - timedelta(minutes=1)).isoformat()

    assert client.post(LINKS, {"label": ""}, content_type="application/json").status_code == 400
    refused = client.post(LINKS, {"label": "x", "expires_at": past}, content_type="application/json")
    assert refused.status_code == 400
    assert "expires_at" in refused.json()


def test_only_its_maker_puts_their_name_on_a_link(client, maker):
    theirs, _ = a_link(someone("carol"))
    mine, _ = a_link(maker)

    def naming(link):
        return client.patch(
            detail(link), {"names_issuer": True}, content_type="application/json", headers={"If-Match": "*"}
        )

    assert naming(theirs).status_code == 400
    assert naming(mine).status_code == 200


def test_revoking_asks_for_proof_and_is_for_good(client, maker, headless):
    link, _ = a_link(maker)
    revoke = api_path("invitations:join-links-revoke", link.pk)

    assert client.post(revoke, headers={"If-Match": "*"}).status_code == 403
    headless.prove()
    assert client.post(revoke, headers={"If-Match": "*"}).json()["is_revoked"] is True
    # A proof is spent on the act it allowed.
    headless.prove()
    assert client.post(revoke, headers={"If-Match": "*"}).json()["is_revoked"] is True

    link.refresh_from_db()
    link.is_revoked = False
    with pytest.raises(ProgrammingError):
        link.save()


def test_an_unused_link_is_deleted_and_a_used_one_kept(client, maker):
    unused, _ = a_link(maker)
    used, _ = a_link(maker)
    PublicInvitationRedemption.objects.create(invitation=used, user=someone("dave"))

    assert client.delete(detail(unused), headers={"If-Match": "*"}).status_code == 204
    assert client.delete(detail(used), headers={"If-Match": "*"}).status_code == 400
    assert list(PublicInvitation.objects.all()) == [used]


@pytest.mark.parametrize(
    "fields",
    [{"max_uses": 1}, {"is_revoked": True}],
)
def test_the_database_refuses_a_use_of_a_shut_link(maker, fields):
    link, _ = a_link(maker, **fields)
    if fields.get("max_uses"):
        PublicInvitationRedemption.objects.create(invitation=link, user=someone("erin"))

    with pytest.raises(ProgrammingError):
        PublicInvitationRedemption.objects.create(invitation=link, user=someone("frank"))


def test_staff_read_the_links_and_make_none(client, signed_in):
    signed_in.is_staff = True
    signed_in.save()

    assert client.get(LINKS).status_code == 200
    assert client.post(LINKS, {"label": "x"}, content_type="application/json").status_code == 403


def test_no_link_is_served_while_invitations_are_off(client, maker, invitations_off):
    assert client.get(LINKS).status_code == 404


def _revoke_all(client, *links):
    ids = [str(link.pk) for link in links]
    return client.post(api_path("invitations:join-links-revoke-many"), {"ids": ids}, "application/json")


def test_several_links_are_revoked_at_once_after_a_proof(client, maker, headless):
    first, _ = a_link(maker)
    second, _ = a_link(maker, is_revoked=True)
    third, _ = a_link(maker)

    assert _revoke_all(client, first, second).status_code == 403
    assert not PublicInvitation.objects.filter(pk=first.pk, is_revoked=True).exists()
    headless.prove()

    assert _revoke_all(client, first, second, PublicInvitation(label="gone")).status_code == 204
    revoked = set(PublicInvitation.objects.filter(is_revoked=True).values_list("pk", flat=True))
    assert revoked == {first.pk, second.pk}
    assert third.pk not in revoked


def test_revoking_no_link_is_a_bad_request(client, maker, headless):
    headless.prove()

    response = _revoke_all(client)

    assert response.status_code == 400
    assert "ids" in response.json()


def test_revoking_several_needs_the_permission(client, signed_in, headless):
    link, _ = a_link(signed_in)
    headless.prove()

    assert _revoke_all(client, link).status_code == 403
    assert not PublicInvitation.objects.get(pk=link.pk).is_revoked
