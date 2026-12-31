"""Opening an invitation's link, and signing up through it while signups are closed."""

from datetime import timedelta

import pytest
{%- if cookiecutter.social_login != "excluded" %}
from allauth.account.models import EmailAddress
{%- if cookiecutter.phone != "required" %}
from django.core import mail
{%- endif %}
{%- endif %}
from django.utils import timezone

from apps.common.links import api_path
from apps.invitations.models import DirectInvitation
from apps.invitations.tests.conftest import a_link, holding, invited, signing_up
from apps.users.models.group import Group
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.permissions import Permission
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.tests.conftest import back_from_a_provider
{%- endif %}


pytestmark = pytest.mark.django_db


CARRIED = api_path("invitations:invitation-tokens-carried")


def seen(token):
    return api_path("invitations:invitation-tokens-detail", token)


def claim(client, token):
    return client.post(api_path("invitations:invitation-tokens-claim", token))


def decline(client, token):
    return client.post(api_path("invitations:invitation-tokens-decline", token))


@pytest.fixture(autouse=True)
def _signups_by_invitation_only(db):
    SiteSettings.objects.create(signup_policy=SiteSettings.SignupPolicy.INVITATIONS)


def test_whoever_holds_the_token_sees_what_it_carries(client, boss):
    _, token = invited(
        boss,
        is_staff=True,
        permissions=holding(Permission.USERS_MANAGE_USER, Permission.USERS_GRANT_RIGHTS),
        groups=[Group.objects.create(name="Support")],
    )

    assert client.get(seen(token)).json() == {
        "kind": "personal",
        "email": "new@example.test",
        "strict_to_email": True,
        "grants_is_staff": True,
        "grants_is_superuser": False,
        "grants_groups": ["Support"],
        "grants_permissions": [
            "Change what other people may do",
            "See everybody's account, and activate or deactivate them",
        ],
        "expires_at": None,
        "invited_by": "boss",
    }


@pytest.mark.parametrize("names_issuer, named", [(False, None), (True, "boss")])
def test_a_link_names_its_maker_only_when_made_to(client, boss, names_issuer, named):
    _, token = a_link(boss, names_issuer=names_issuer)

    assert client.get(seen(token)).json()["invited_by"] == named


def test_an_unknown_token_answers_as_a_spent_one(client, boss):
    invitation, token = invited(boss)
    decline(client, token)

    assert client.get(seen(token)).status_code == 404
    assert client.get(seen("never-issued")).status_code == 404
    invitation.refresh_from_db()
    assert invitation.status == DirectInvitation.Status.DECLINED


def test_signing_up_through_an_invitation_grants_what_it_carries(client, headless, boss):
    group = Group.objects.create(name="Support")
    _, token = invited(boss, is_staff=True, permissions=holding(Permission.USERS_MANAGE_USER), groups=[group])

    assert claim(client, token).status_code == 204
    assert client.get(CARRIED).json() == {"carried": True, "email": "new@example.test", "invited_by": "boss"}
    headless.call("POST", "account:signup", signing_up("new@example.test"))

    user = User.objects.get(email="new@example.test")
    assert user.is_staff and not user.is_superuser
    assert user.has_perm(Permission.USERS_MANAGE_USER)
    assert list(user.groups.all()) == [group]
    invitation = DirectInvitation.objects.get()
    assert (invitation.status, invitation.accepted_by) == (DirectInvitation.Status.ACCEPTED, user)
    assert client.get(CARRIED).json() == {"carried": False, "email": None, "invited_by": None}


def test_the_account_an_invitation_made_can_be_deleted_and_the_invitation_forgets_it(client, headless, boss):
    invitation, token = invited(boss)
    claim(client, token)
    headless.call("POST", "account:signup", signing_up("new@example.test"))

    User.objects.get(email="new@example.test").delete()

    invitation.refresh_from_db()
    assert (invitation.status, invitation.accepted_by) == (DirectInvitation.Status.ACCEPTED, None)


def test_a_strict_invitation_lets_in_only_its_address(client, headless, boss):
    _, token = invited(boss)
    claim(client, token)

    response = headless.call("POST", "account:signup", signing_up("someone-else@example.test"))

    assert response.status_code == 400
    # On the address field, in words that don't name the address it was sent to.
    assert response.json()["errors"] == [
        {
            "message": "Your invitation was sent to a different address. Sign up with that one.",
            "code": "invited_elsewhere",
            "param": "email",
        }
    ]
    assert not User.objects.filter(email="someone-else@example.test").exists()


def test_a_loose_invitation_lets_in_another_address(client, headless, boss):
    _, token = invited(boss, strict_to_email=False)
    claim(client, token)

    headless.call("POST", "account:signup", signing_up("work@example.test"))

    assert DirectInvitation.objects.get().accepted_by == User.objects.get(email="work@example.test")


def test_an_issuer_who_lost_a_right_takes_it_out_of_their_invitations(client, boss):
    _, token = invited(boss, is_superuser=True)
    boss.is_superuser = False
    boss.save()

    assert client.get(seen(token)).status_code == 404


def test_an_invitation_carrying_rights_dies_with_its_issuer(client, boss):
    _, token = invited(boss, is_staff=True)
    boss.delete()

    assert client.get(seen(token)).status_code == 404


def test_an_invitation_carrying_nothing_outlives_its_issuer(client, boss):
    _, token = invited(boss)
    boss.delete()

    assert client.get(seen(token)).json()["invited_by"] is None


def test_a_lapsed_invitation_is_gone(client, boss):
    invitation, token = invited(boss, expires_at=timezone.now() + timedelta(days=1))
    DirectInvitation.objects.filter(pk=invitation.pk).update(expires_at=timezone.now() - timedelta(seconds=1))

    assert claim(client, token).status_code == 404


def test_a_join_link_lets_in_as_many_as_it_allows(client, headless, boss):
    link, token = a_link(boss, max_uses=1)
    claim(client, token)
    headless.call("POST", "account:signup", signing_up("first@example.test", "first"))

    assert link.redemptions.get().user.email == "first@example.test"
    assert claim(client, token).status_code == 404


def test_a_join_link_asks_nobody_so_nobody_declines_it(client, boss):
    _, token = a_link(boss)

    assert decline(client, token).status_code == 404


def test_somebody_signed_in_claims_nothing(client, signed_in, boss):
    _, token = invited(boss)

    assert claim(client, token).status_code == 403


def test_without_an_invitation_signups_stay_closed(headless):
    response = headless.call("POST", "account:signup", signing_up("new@example.test"))

    assert response.status_code == 403


def test_switching_invitations_off_shuts_one_already_claimed(client, headless, boss, settings):
    _, token = invited(boss)
    claim(client, token)
    settings.INVITATIONS_ENABLED = False

    assert headless.call("POST", "account:signup", signing_up("new@example.test")).status_code == 403


def test_no_invitation_opens_anything_while_they_are_off(client, boss, invitations_off):
    _, token = invited(boss)

    assert client.get(seen(token)).status_code == 404
{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.parametrize("address, opens", [("new@example.test", True), ("other@example.test", False)])
def test_a_provider_signs_up_only_the_address_a_strict_invitation_names(client, boss, address, opens):
    from types import SimpleNamespace

    from django.test import RequestFactory

    from apps.users.adapters.social_account import SocialAccountAdapter

    _, token = invited(boss)
    request = RequestFactory().get("/")
    request.session = {"invitation_token": token}
    sociallogin = SimpleNamespace(email_addresses=[SimpleNamespace(email=address)], user=SimpleNamespace(email=""))

    assert SocialAccountAdapter().is_open_for_signup(request, sociallogin) is opens


@pytest.mark.parametrize("confirmed", [False, True])
def test_only_the_invited_address_signs_somebody_in_through_a_provider(client, headless, boss, providers, confirmed):
    """GitHub lists addresses nobody confirmed: one added there must not borrow the confirmation of another."""
    _, token = invited(boss, is_staff=True)
    claim(client, token)
    back_from_a_provider(
        client.session,
        "new@example.test",
        addresses=[
            EmailAddress(email="own@example.test", verified=True, primary=True),
            EmailAddress(email="new@example.test", verified=confirmed, primary=False),
        ],
    )

    headless.call("POST", "socialaccount:provider_signup", signing_up("new@example.test"))

    user = User.objects.get(email="new@example.test")
    assert list(EmailAddress.objects.filter(user=user).values_list("email", "verified")) == [
        ("new@example.test", confirmed)
    ]
{%- if cookiecutter.phone != "required" %}
    assert ("_auth_user_id" in client.session) is confirmed
    assert [message.to for message in mail.outbox] == ([] if confirmed else [["new@example.test"]])
{%- else %}
    # Their number is still to be confirmed too.
    assert "_auth_user_id" not in client.session
{%- endif %}


def test_a_loose_invitation_keeps_every_address_the_provider_lists(client, headless, boss, providers):
    _, token = invited(boss, strict_to_email=False)
    claim(client, token)
    back_from_a_provider(client.session, "own@example.test")

    headless.call("POST", "socialaccount:provider_signup", signing_up("own@example.test"))

    assert EmailAddress.objects.get(email="own@example.test").verified
{%- endif %}
