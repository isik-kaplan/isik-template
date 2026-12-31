"""What each answer says, word for word, and the edges between one outcome and the next."""

from datetime import timedelta
from types import SimpleNamespace

import pgtrigger
import pytest
from allauth.account.models import EmailAddress
from django.apps import apps
from django.core import mail
from django.utils import timezone

from apps.common.db import model_db_name
from apps.common.links import api_path, auth_path
from apps.invitations import sql
from apps.invitations.lookup import SESSION_KEY, carried_by, find
from apps.invitations.models import DirectInvitation, PublicInvitation, PublicInvitationRedemption
from apps.invitations.receivers import spend_the_invitation_carried
from apps.invitations.services import accept_direct_invitation, addresses_of, is_open
from apps.invitations.tests.conftest import a_link, holding, invited, signing_up
from apps.invitations.tokens import mint
from apps.users.models.group import Group
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.permissions import Permission


pytestmark = pytest.mark.django_db

INVITATIONS = api_path("invitations:invitations-list")
LINKS = api_path("invitations:join-links-list")
CARRIED = api_path("invitations:invitation-tokens-carried")
GONE = {"detail": "This invitation is no longer open.", "code": "not_found"}


def token_route(name, token):
    return api_path(f"invitations:invitation-tokens-{name}", token)


@pytest.fixture
def granter(signed_in, headless):
    """Staff who may invite and grant, holding what they may hand on, having just proved who they are."""
    signed_in.is_staff = True
    signed_in.save()
    signed_in.user_permissions.add(
        *holding(Permission.INVITATIONS_ISSUE_INVITATION, Permission.USERS_GRANT_RIGHTS, Permission.USERS_MANAGE_USER)
    )
    headless.prove()
    return signed_in


def someone(name, **fields):
    return User.objects.create_user(username=name, email=f"{name}@example.test", password="x", **fields)


def test_the_mail_names_the_inviter_the_rank_the_deadline_and_carries_the_token(client, boss):
    deadline = timezone.now() + timedelta(days=3)
    client.force_login(boss)
    from conftest import give_authentication_records

    session = client.session
    give_authentication_records(
        session, boss, [{"method": "password", "at": timezone.now().timestamp(), "reauthenticated": True}]
    )
    session.save()

    answer = client.post(
        INVITATIONS,
        {
            "email": "new@example.test",
            "grants_is_superuser": True,
            "expires_at": deadline.isoformat(),
            "strict_to_email": False,
        },
        content_type="application/json",
    )

    assert answer.status_code == 201
    assert (answer.json()["strict_to_email"], answer.json()["expires_at"] is not None) == (False, True)
    (sent,) = mail.outbox
    assert "boss invites you to" in sent.body
    assert "- Superuser access" in sent.body
    assert "It works until" in sent.body
    token = sent.body.split("/auth/invitation/")[1].split()[0]
    assert find(token) == DirectInvitation.objects.get()


def test_the_mail_names_staff_as_staff(boss):
    from apps.invitations.mail import send_direct_invitation

    invitation, token = invited(boss, is_staff=True)
    send_direct_invitation(invitation, token=token, invited_by="Boss")

    (sent,) = mail.outbox
    assert ("- Staff access" in sent.body, "Superuser" in sent.body) == (True, False)


def test_staff_who_may_not_grant_invite_nobody_as_staff(client, signed_in, headless):
    signed_in.is_staff = True
    signed_in.save()
    signed_in.user_permissions.add(*holding(Permission.INVITATIONS_ISSUE_INVITATION))
    headless.prove()

    answer = client.post(
        INVITATIONS, {"email": "new@example.test", "grants_is_staff": True}, content_type="application/json"
    )

    assert (answer.status_code, answer.json()["detail"]) == (403, "You cannot change what other people may do.")


def test_the_right_to_grant_goes_to_staff(client, granter):
    body = {
        "email": "new@example.test",
        "grants_is_staff": True,
        "grants_permissions": [str(Permission.USERS_GRANT_RIGHTS)],
    }

    assert client.post(INVITATIONS, body, content_type="application/json").status_code == 201


def test_an_address_already_on_an_account_is_said_plainly(client, granter):
    owner = someone("owner")
    EmailAddress.objects.create(user=owner, email="Second@example.test", verified=True, primary=False)

    answer = client.post(INVITATIONS, {"email": "second@example.test"}, content_type="application/json")

    assert answer.json() == {
        "email": [{"message": "Somebody with that address already has an account.", "code": "invalid"}]
    }


def test_a_malformed_invitation_is_refused_before_anything_is_made(client, granter):
    answer = client.post(INVITATIONS, {"email": "not an address"}, content_type="application/json")

    assert (answer.status_code, list(answer.json())) == (400, ["email"])
    assert not DirectInvitation.objects.exists()


@pytest.mark.parametrize("lost", ["permission", "staff rank"])
def test_an_invitation_carrying_one_right_dies_with_the_issuer_s_hold_on_it(granter, lost):
    # Not "staff rank" through the grant permission: a demotion off staff is the rank itself going.
    if lost == "permission":
        lead = someone("lead", is_superuser=True)
        _, token = invited(lead, permissions=holding(Permission.USERS_DELETE_USER))
        lead.is_superuser = False
        lead.save()
    else:
        _, token = invited(granter, is_staff=True)
        granter.is_staff = False
        granter.save()

    assert find(token) is None


def test_accepting_makes_a_superuser_of_somebody_invited_as_one(boss):
    invitation, _ = invited(boss, is_superuser=True)
    newcomer = someone("newcomer")

    accept_direct_invitation(invitation, newcomer)

    newcomer.refresh_from_db()
    assert (newcomer.is_superuser, newcomer.is_staff) == (True, False)


def test_every_address_an_account_answers_to_counts_lowercased(boss):
    person = someone("Mixed")
    person.email = "Mixed@Example.test"
    person.save()
    EmailAddress.objects.create(user=person, email="Other@Example.test", verified=False, primary=False)
    EmailAddress.objects.create(user=boss, email="Boss@Example.test", verified=False, primary=False)

    assert addresses_of(person) == {"mixed@example.test", "other@example.test"}


def test_the_receiver_spends_nothing_on_a_signup_at_another_address(boss):
    invitation, token = invited(boss)
    stranger = someone("stranger")
    request = SimpleNamespace(session={SESSION_KEY: token})

    spend_the_invitation_carried(sender=None, request=request, user=stranger)

    invitation.refresh_from_db()
    assert (invitation.status, request.session) == (DirectInvitation.Status.PENDING, {})


def test_a_join_link_is_carried_into_one_signup_only(client, headless, boss, settings):
    SiteSettings.objects.create(signup_policy=SiteSettings.SignupPolicy.INVITATIONS)
    _, token = a_link(boss)
    client.post(token_route("claim", token))

    headless.call("POST", "account:signup", signing_up("first@example.test", "first"))

    assert client.get(CARRIED).json() == {"carried": False, "email": None, "invited_by": None}


def test_an_app_signs_up_through_the_invitation_it_sends_in_a_header(client, boss, settings):
    SiteSettings.objects.create(signup_policy=SiteSettings.SignupPolicy.INVITATIONS)
    invitation, token = invited(boss)
    body = signing_up("new@example.test")
    signup, host = auth_path("headless:app:account:signup"), f"auth.{settings.PARENT_HOST}"

    refused = client.post(signup, body, content_type="application/json", HTTP_HOST=host)
    answer = client.post(signup, body, content_type="application/json", HTTP_HOST=host, HTTP_X_INVITATION_TOKEN=token)

    assert refused.status_code == 403
    assert answer.status_code in (200, 401)
    assert User.objects.filter(email="new@example.test").exists()
    invitation.refresh_from_db()
    assert invitation.status == DirectInvitation.Status.ACCEPTED


def test_declining_answers_204_and_drops_the_claim(client, boss):
    _, token = invited(boss)
    client.post(token_route("claim", token))

    declined = client.post(token_route("decline", token))

    assert declined.status_code == 204
    assert client.get(CARRIED).json() == {"carried": False, "email": None, "invited_by": None}


def test_a_gone_token_says_so_in_one_way_whatever_was_asked(client, boss):
    _, token = a_link(boss)

    assert client.get(token_route("detail", "nope")).json() == GONE
    assert client.post(token_route("decline", token)).json() == GONE


def test_somebody_signed_in_is_told_to_sign_out(client, signed_in, boss):
    _, token = invited(boss)

    answer = client.post(token_route("claim", token))

    assert answer.json()["detail"] == "You are signed in already. Sign out to accept an invitation."


def test_a_holder_sees_a_link_s_terms_and_nothing_of_its_maker(client, boss):
    deadline = timezone.now() + timedelta(days=2)
    _, token = a_link(boss, expires_at=deadline)

    seen = client.get(token_route("detail", token)).json()

    assert seen == {
        "kind": "public",
        "email": None,
        "strict_to_email": False,
        "grants_is_staff": False,
        "grants_is_superuser": False,
        "grants_groups": [],
        "grants_permissions": [],
        "expires_at": seen["expires_at"],
        "invited_by": None,
    }
    assert seen["expires_at"] is not None


def test_a_holder_sees_a_personal_invitation_s_deadline(client, boss):
    _, token = invited(boss, expires_at=timezone.now() + timedelta(days=2))

    assert client.get(token_route("detail", token)).json()["expires_at"] is not None


def test_an_accepted_invitation_names_who_accepted_it(client, granter, boss):
    invitation, _ = invited(boss, email="joined@example.test")
    accept_direct_invitation(invitation, someone("joiner"))

    (row,) = client.get(INVITATIONS).json()["results"]

    assert row["accepted_by_name"] == "joiner"


def test_withdrawing_an_answered_invitation_says_why_not(client, granter, boss):
    invitation, _ = invited(boss)
    invitation.status = DirectInvitation.Status.DECLINED
    invitation.save()

    answer = client.delete(api_path("invitations:invitations-detail", invitation.pk), headers={"If-Match": "*"})

    assert answer.json() == [
        {"message": "An answered invitation is kept; only a pending one can be withdrawn.", "code": "invalid"}
    ]


@pytest.fixture
def maker(signed_in):
    signed_in.user_permissions.add(*holding(Permission.INVITATIONS_ISSUE_PUBLIC_INVITATION))
    return signed_in


def test_each_new_link_answers_with_its_own_token_and_resolves_by_it(client, maker):
    made = [client.post(LINKS, {"label": label}, content_type="application/json").json() for label in ("a", "b")]

    assert [link["invitation"]["label"] for link in made] == ["a", "b"]
    for link in made:
        assert find(link["token"]).label == link["invitation"]["label"]


def test_a_malformed_link_is_refused_before_anything_is_made(client, maker):
    answer = client.post(LINKS, {"label": "x", "max_uses": "many"}, content_type="application/json")

    assert (answer.status_code, list(answer.json())) == (400, ["max_uses"])


def test_a_past_expiry_is_refused_in_words(client, maker):
    past = (timezone.now() - timedelta(minutes=1)).isoformat()

    answer = client.post(LINKS, {"label": "x", "expires_at": past}, content_type="application/json")

    assert answer.json() == {
        "expires_at": [{"message": "Set an expiry in the future; revoke the link to shut it now.", "code": "invalid"}]
    }


def test_a_lapsed_link_keeps_its_deadline_through_an_edit(client, maker):
    link, _ = a_link(maker)
    lapsed = timezone.now() - timedelta(days=7)
    # A link that lapsed on its own, which no write could have set directly.
    with pgtrigger.ignore("invitations.PublicInvitation:refuse_an_expiry_in_the_past"):
        PublicInvitation.objects.filter(pk=link.pk).update(expires_at=lapsed)

    detail = api_path("invitations:join-links-detail", link.pk)
    # Sent back as it was read, as an edit form does.
    kept = client.get(detail).json()["expires_at"]

    edited = client.patch(
        detail,
        {"label": "renamed", "expires_at": kept},
        content_type="application/json",
        headers={"If-Match": "*"},
    )

    assert (edited.status_code, edited.json()["label"]) == (200, "renamed")


def test_naming_another_s_link_is_refused_in_words_and_unnaming_is_anybody_s(client, maker):
    theirs, _ = a_link(someone("carol"), names_issuer=True)
    detail = api_path("invitations:join-links-detail", theirs.pk)

    unnamed = client.patch(detail, {"names_issuer": False}, content_type="application/json", headers={"If-Match": "*"})
    named = client.patch(detail, {"names_issuer": True}, content_type="application/json", headers={"If-Match": "*"})

    assert unnamed.status_code == 200
    assert named.json() == {
        "names_issuer": [{"message": "Only whoever made a link may put their name on it.", "code": "invalid"}]
    }


def test_deleting_a_used_link_says_to_revoke_it(client, maker):
    link, _ = a_link(maker)
    PublicInvitationRedemption.objects.create(invitation=link, user=someone("dave"))

    answer = client.delete(api_path("invitations:join-links-detail", link.pk), headers={"If-Match": "*"})

    assert answer.json() == [
        {"message": "Somebody signed up through this link, so it is kept; revoke it instead.", "code": "invalid"}
    ]


def test_the_deadline_itself_is_already_too_late(monkeypatch, client, granter, boss, maker):
    """Each comparison against the clock agrees with the trigger's `<=`: at the deadline, it is over."""
    moment = timezone.now() + timedelta(days=1)
    invitation, token = invited(boss, expires_at=moment)
    link, _ = a_link(maker)
    monkeypatch.setattr(timezone, "now", lambda: moment)

    assert is_open(invitation) is False
    assert client.get(INVITATIONS).json()["results"][0]["expired"] is True
    answer = client.patch(
        api_path("invitations:join-links-detail", link.pk),
        {"expires_at": moment.isoformat()},
        content_type="application/json",
        headers={"If-Match": "*"},
    )
    assert answer.status_code == 400


def test_a_token_is_256_random_bits():
    token, _ = mint()

    assert len(token) == 43


def test_ready_hooks_up_the_receiver_again():
    apps.get_app_config("invitations").ready()


@pytest.mark.parametrize(
    ("build", "model", "names"),
    [
        (sql.refuse_a_malformed_new_invitation, DirectInvitation, ["NEW.status", "NEW.issued_by_id"]),
        (sql.refuse_deleting_an_answered_invitation, DirectInvitation, ["OLD.status"]),
        (sql.refuse_a_join_link_without_an_issuer, PublicInvitation, ["NEW.issued_by_id"]),
        (
            sql.refuse_deleting_a_used_join_link,
            PublicInvitation,
            [f"FROM {model_db_name(PublicInvitationRedemption)}", "invitation_id = OLD.id"],
        ),
        (sql.refuse_unrevoking_a_join_link, PublicInvitation, ["OLD.is_revoked", "NEW.is_revoked"]),
        (sql.refuse_an_expiry_in_the_past, PublicInvitation, ["NEW.expires_at", "OLD.expires_at"]),
        (
            sql.refuse_a_use_of_a_shut_join_link,
            PublicInvitationRedemption,
            [
                "SELECT max_uses, expires_at, is_revoked",
                f"FROM {model_db_name(PublicInvitation)} WHERE id = NEW.invitation_id",
                f"FROM {model_db_name(PublicInvitationRedemption)} WHERE invitation_id = NEW.invitation_id",
            ],
        ),
    ],
)
def test_each_trigger_names_its_tables_and_columns_from_the_models(build, model, names):
    body = build(model)

    for name in names:
        assert name in body


def test_groups_count_towards_nothing_carried_once_the_group_is_gone(boss):
    group = Group.objects.create(name="ops")
    _, token = invited(boss, groups=[group])
    group.delete()

    assert find(token) is not None


def test_an_address_on_an_account_without_an_address_row_is_still_taken(client, granter):
    someone("plain")

    answer = client.post(INVITATIONS, {"email": "PLAIN@example.test"}, content_type="application/json")

    assert answer.status_code == 400


def test_only_a_pending_invitation_is_open(boss):
    pending, _ = invited(boss)
    declined, _ = invited(boss, email="no@example.test")
    declined.status = DirectInvitation.Status.DECLINED
    declined.save()

    assert (is_open(pending), is_open(declined)) == (True, False)


def test_a_link_is_described_with_no_address_at_all(boss):
    from apps.invitations.holder import as_seen_by_its_holder

    link, _ = a_link(boss)

    assert as_seen_by_its_holder(link)["email"] is None
    assert set(as_seen_by_its_holder(link)) == {
        "kind",
        "email",
        "strict_to_email",
        "grants_is_staff",
        "grants_is_superuser",
        "grants_groups",
        "grants_permissions",
        "expires_at",
        "invited_by",
    }


def test_anybody_may_edit_a_link_that_names_nobody(client, maker):
    theirs, _ = a_link(someone("erin"))

    answer = client.patch(
        api_path("invitations:join-links-detail", theirs.pk),
        {"label": "renamed"},
        content_type="application/json",
        headers={"If-Match": "*"},
    )

    assert answer.status_code == 200


def test_a_request_with_no_session_and_no_token_carries_nothing():
    # An app's request before it signs in has no session at all.
    assert carried_by(SimpleNamespace(headers={})) is None
