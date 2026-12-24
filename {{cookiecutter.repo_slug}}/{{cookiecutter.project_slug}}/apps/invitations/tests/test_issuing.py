import uuid
from datetime import timedelta

import pytest
from django.core import mail
from django.core.exceptions import ValidationError
from django.db import ProgrammingError
from django.utils import timezone

from apps.common.links import api_path
from apps.common.models import IdempotencyClaim
from apps.invitations.lookup import find
from apps.invitations.models import DirectInvitation
from apps.invitations.tests.conftest import a_link, holding, invited
from apps.users.models.group import Group
from apps.users.names import label
from apps.users.permissions import Permission


pytestmark = pytest.mark.django_db


INVITATIONS = api_path("invitations:invitations-list")


def detail(invitation):
    return api_path("invitations:invitations-detail", invitation.pk)


@pytest.fixture
def issuer(signed_in, headless):
    """Staff who may invite and grant what they hold, having just proved who they are."""
    signed_in.is_staff = True
    signed_in.save()
    signed_in.user_permissions.add(
        *holding(Permission.INVITATIONS_ISSUE_INVITATION, Permission.USERS_GRANT_RIGHTS, Permission.USERS_MANAGE_USER)
    )
    headless.prove()
    return signed_in


def test_an_invitation_carries_rights_and_goes_to_its_address_alone(client, issuer):
    group = Group.objects.create(name="Support")
    group.permissions.set(holding(Permission.USERS_MANAGE_USER))

    response = client.post(
        INVITATIONS,
        {
            "email": "new@example.test",
            "grants_is_staff": True,
            "grants_permissions": [str(Permission.USERS_MANAGE_USER)],
            "grants_groups": [str(group.pk)],
        },
        content_type="application/json",
    )

    assert response.status_code == 201
    body = response.json()
    assert (body["email"], body["grants_is_staff"], body["grants_permissions"]) == (
        "new@example.test",
        True,
        [str(Permission.USERS_MANAGE_USER)],
    )
    assert body["grants_groups"] == [str(group.pk)]
    assert body["issued_by_name"] == label(issuer)
    assert "token" not in body
    (sent,) = mail.outbox
    assert sent.to == ["new@example.test"]
    assert "/auth/invitation/" in sent.body


@pytest.mark.parametrize(
    "asked, refused",
    [
        ({"grants_is_superuser": True}, "is_superuser"),
        ({"grants_permissions": [str(Permission.USERS_DELETE_USER)]}, "permissions"),
    ],
)
def test_nobody_invites_somebody_to_more_than_they_may_grant(client, issuer, asked, refused):
    response = client.post(INVITATIONS, {"email": "new@example.test", **asked}, content_type="application/json")

    assert response.status_code == 400
    assert refused in response.json()
    assert not DirectInvitation.objects.exists()


def test_a_group_s_permissions_count_as_granted(client, issuer):
    group = Group.objects.create(name="Deleters")
    group.permissions.set(holding(Permission.USERS_DELETE_USER))

    response = client.post(
        INVITATIONS, {"email": "new@example.test", "grants_groups": [str(group.pk)]}, content_type="application/json"
    )

    assert response.status_code == 400


def test_somebody_with_an_account_is_not_invited(client, issuer):
    response = client.post(INVITATIONS, {"email": "ALICE@example.test"}, content_type="application/json")

    assert response.status_code == 400
    assert response.json()["email"]


def test_one_address_waits_on_one_invitation_at_a_time(boss):
    invited(boss)

    with pytest.raises(ValidationError):
        invited(boss, email="NEW@example.test")


def test_staff_read_the_invitations_and_do_not_invite(client, signed_in, boss):
    invited(boss)
    signed_in.is_staff = True
    signed_in.save()

    assert client.get(INVITATIONS).json()["count"] == 1
    assert client.post(INVITATIONS, {"email": "x@example.test"}, content_type="application/json").status_code == 403


def test_inviting_asks_the_issuer_to_prove_who_they_are(client, signed_in):
    signed_in.user_permissions.add(*holding(Permission.INVITATIONS_ISSUE_INVITATION))

    response = client.post(INVITATIONS, {"email": "new@example.test"}, content_type="application/json")

    assert response.status_code == 403
    assert response.headers.get("X-Reauthentication-Required")


def test_a_pending_invitation_is_withdrawn_and_an_answered_one_kept(client, issuer, boss):
    pending, _ = invited(boss)
    answered, _ = invited(boss, email="other@example.test")
    answered.status = DirectInvitation.Status.DECLINED
    answered.save()

    assert client.delete(detail(pending), headers={"If-Match": "*"}).status_code == 204
    assert client.delete(detail(answered), headers={"If-Match": "*"}).status_code == 400
    assert list(DirectInvitation.objects.all()) == [answered]


def test_the_database_keeps_an_answer_however_it_is_deleted(boss):
    invitation, _ = invited(boss)
    invitation.status = DirectInvitation.Status.DECLINED
    invitation.save()

    with pytest.raises(ProgrammingError):
        DirectInvitation.objects.filter(pk=invitation.pk).delete()


def test_each_kind_names_itself_as_people_would(boss):
    invitation, _ = invited(boss)
    link, _ = a_link(boss)

    assert (str(invitation), str(link)) == ("new@example.test (pending)", "a link")


def test_an_answer_is_never_taken_back(boss):
    invitation, _ = invited(boss)
    invitation.status = DirectInvitation.Status.DECLINED
    invitation.save()
    invitation.status = DirectInvitation.Status.PENDING

    with pytest.raises(ProgrammingError):
        invitation.save()


def test_an_invitation_past_its_expiry_says_so(client, issuer, boss):
    invited(boss, expires_at=timezone.now() + timedelta(days=1))
    lapsed, _ = invited(boss, email="late@example.test", expires_at=timezone.now() + timedelta(days=1))
    DirectInvitation.objects.filter(pk=lapsed.pk).update(expires_at=timezone.now() - timedelta(seconds=1))

    rows = {row["email"]: row["expired"] for row in client.get(INVITATIONS).json()["results"]}

    assert rows == {"new@example.test": False, "late@example.test": True}


def test_nothing_is_served_while_invitations_are_off(client, issuer, invitations_off):
    assert client.get(INVITATIONS).status_code == 404


def _withdraw(client, *invitations):
    ids = [str(invitation.pk) for invitation in invitations]
    return client.post(api_path("invitations:invitations-withdraw"), {"ids": ids}, "application/json")


def test_several_pending_invitations_are_withdrawn_at_once(client, issuer, boss):
    first, _ = invited(boss)
    second, _ = invited(boss, email="other@example.test")

    assert _withdraw(client, first, second, DirectInvitation(email="gone@example.test")).status_code == 204
    assert not DirectInvitation.objects.exists()


def test_withdrawing_no_invitation_is_a_bad_request(client, issuer):
    response = _withdraw(client)

    assert response.status_code == 400
    assert "ids" in response.json()


def test_one_answered_invitation_among_several_withdraws_none(client, issuer, boss):
    pending, _ = invited(boss)
    answered, _ = invited(boss, email="other@example.test")
    answered.status = DirectInvitation.Status.DECLINED
    answered.save()

    response = _withdraw(client, pending, answered)

    assert response.status_code == 400
    assert DirectInvitation.objects.count() == 2


def test_withdrawing_several_needs_the_permission(client, signed_in, boss):
    pending, _ = invited(boss)

    assert _withdraw(client, pending).status_code == 403
    assert DirectInvitation.objects.filter(pk=pending.pk).exists()


CONSOLE = "django.core.mail.backends.console.EmailBackend"


def _invite(client, **headers):
    return client.post(INVITATIONS, {"email": "new@example.test"}, content_type="application/json", headers=headers)


def test_with_no_mail_sent_the_answer_carries_the_link_and_nothing_else_does(client, issuer, settings, caplog, capsys):
    settings.EMAIL_BACKEND = CONSOLE

    answer = _invite(client)

    assert answer.status_code == 201
    row = client.get(INVITATIONS).json()["results"][0]
    invitation = DirectInvitation.objects.get()
    link = answer.json()["link"]
    # Everything a list says, and the link.
    assert answer.json() == {**row, "link": link}
    page, token = link.rsplit("/", 1)
    assert page == f"{settings.FRONTEND_ORIGIN}/auth/invitation"
    assert find(token) == invitation
    assert "link" not in client.get(detail(invitation)).json()
    assert token not in caplog.text
    # The mail is still printed, where it always was.
    assert link in capsys.readouterr().out.replace("=\n", "")
    for model in (IdempotencyClaim, invitation.events.model):
        assert model.objects.exists()
        assert token not in str(list(model.objects.values()))


def test_with_mail_sent_the_answer_has_no_link(client, issuer):
    assert "link" not in _invite(client).json()


def test_a_link_said_once_is_not_said_to_a_retry(client, issuer, headless, settings):
    settings.EMAIL_BACKEND = CONSOLE
    key = {"Idempotency-Key": str(uuid.uuid4())}

    assert _invite(client, **key).status_code == 201
    headless.prove()
    again = _invite(client, **key)

    assert (again.status_code, again.json()["code"]) == (409, "idempotency_key_not_replayable")
    assert DirectInvitation.objects.count() == 1


def test_with_mail_sent_a_retry_is_answered_as_the_first_was(client, issuer, headless):
    key = {"Idempotency-Key": str(uuid.uuid4())}
    first = _invite(client, **key)
    headless.prove()

    again = _invite(client, **key)

    assert (again.status_code, again.json()) == (201, first.json())
    assert again.headers["Idempotent-Replayed"] == "true"
    assert len(mail.outbox) == 1
