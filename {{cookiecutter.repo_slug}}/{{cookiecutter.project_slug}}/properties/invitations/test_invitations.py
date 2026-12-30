"""Invitations, as whoever issues, holds and spends one meets them."""

import time
import uuid
from datetime import timedelta
{%- if cookiecutter.social_login != "excluded" %}
from types import SimpleNamespace
{%- endif %}

import pgtrigger
import pytest
{%- if cookiecutter.social_login != "excluded" %}
from allauth.account.models import EmailAddress
from allauth.socialaccount.models import SocialAccount, SocialLogin
{%- endif %}
from django.contrib.auth.models import Permission as PermissionRow
from django.contrib.contenttypes.models import ContentType
{%- if cookiecutter.social_login != "excluded" %}
from django.contrib.sessions.backends.db import SessionStore
{%- endif %}
from django.core import mail
from django.core.cache import cache
from django.db import transaction
from django.test import Client{% if cookiecutter.social_login != "excluded" %}, RequestFactory{% endif %}
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.links import api_path
from apps.invitations.lookup import {% if cookiecutter.social_login != "excluded" %}SESSION_KEY, {% endif %}find
from apps.invitations.models import DirectInvitation, PublicInvitation, PublicInvitationRedemption
from apps.invitations.services import issue_direct_invitation
from apps.invitations.tokens import mint
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.adapters.social_account import SocialAccountAdapter
{%- endif %}
from apps.users.models.group import Group
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.tests.conftest import PASSWORD, Headless, signup_names
from conftest import give_authentication_records


pytestmark = pytest.mark.django_db

SignupPolicy = SiteSettings.SignupPolicy

GRANT, MANAGE, DELETE = (
    str(Permission.USERS_GRANT_RIGHTS),
    str(Permission.USERS_MANAGE_USER),
    str(Permission.USERS_DELETE_USER),
)
ISSUE, LINKS = str(Permission.INVITATIONS_ISSUE_INVITATION), str(Permission.INVITATIONS_ISSUE_PUBLIC_INVITATION)
GRANTABLE = [GRANT, MANAGE, DELETE]
CONSOLE = "django.core.mail.backends.console.EmailBackend"


def rows(names):
    sentinel = ContentType.objects.get_for_model(PermissionRow)
    return list(PermissionRow.objects.filter(content_type=sentinel, codename__in=names))


def person(email, *, is_staff=False, is_superuser=False, held=()):
    user = User.objects.create_user(email=email, password=PASSWORD, is_staff=is_staff, is_superuser=is_superuser)
    user.user_permissions.set(rows(held))
    return User.objects.get(pk=user.pk)


def proven(user):
    client = Client()
    client.force_login(user)
    session = client.session
    give_authentication_records(session, user, [{"method": "password", "at": time.time(), "reauthenticated": True}])
    session.save()
    return client


def may_give(issuer, *, is_staff, is_superuser, given):
    """The giver rule, said again from its parts: raising anything is a grant, and a grant is of what you hold."""
    if not (is_staff or is_superuser or given):
        return True
    held = issuer.get_all_permissions()
    granter = issuer.is_superuser or (issuer.is_staff and GRANT in held)
    return granter and (issuer.is_superuser or not is_superuser) and set(given) <= held


@given(
    superuser=st.booleans(),
    staff=st.booleans(),
    held=st.sets(st.sampled_from([*GRANTABLE, ISSUE])),
    is_staff=st.booleans(),
    is_superuser=st.booleans(),
    asked=st.sets(st.sampled_from(GRANTABLE)),
    grouped=st.sets(st.sampled_from(GRANTABLE)),
    taken=st.booleans(),
)
# A granter short of superuser, asking for what they hold and then for superuser.
@example(
    superuser=False,
    staff=True,
    held={ISSUE, GRANT, MANAGE},
    is_staff=True,
    is_superuser=False,
    asked={GRANT},
    grouped=set(),
    taken=False,
)
@example(
    superuser=False,
    staff=True,
    held={ISSUE, GRANT, MANAGE},
    is_staff=True,
    is_superuser=True,
    asked=set(),
    grouped=set(),
    taken=False,
)
def test_an_invitation_goes_out_only_carrying_what_its_issuer_may_grant(
    superuser, staff, held, is_staff, is_superuser, asked, grouped, taken
):
    with transaction.atomic():
        mail.outbox.clear()
        issuer = person("issuer@example.test", is_staff=staff, is_superuser=superuser, held=held)
        if taken:
            person("new@example.test")
        group = Group.objects.create(name="drawn")
        group.permissions.set(rows(grouped))
        body = {
            "email": "new@example.test",
            "grants_is_staff": is_staff,
            "grants_is_superuser": is_superuser,
            "grants_permissions": sorted(asked),
            "grants_groups": [str(group.pk)] if grouped else [],
        }

        answer = proven(issuer).post(api_path("invitations:invitations-list"), body, content_type="application/json")

        may_issue = superuser or ISSUE in held
        # Granting the right to grant to somebody who isn't staff would never take effect.
        never_applies = GRANT in asked and not is_staff
        goes = (
            may_issue
            and not taken
            and not never_applies
            and may_give(issuer, is_staff=is_staff, is_superuser=is_superuser, given=asked | grouped)
        )
        raising = is_staff or is_superuser or bool(asked | grouped)
        granter = issuer.is_superuser or (issuer.is_staff and GRANT in issuer.get_all_permissions())
        # Not allowed to grant at all is a refusal of the person; anything else is of what was asked.
        refused_outright = not may_issue or (not taken and raising and not granter)
        expected = 201 if goes else (403 if refused_outright else 400)
        assert answer.status_code == expected, answer.content
        assert len(mail.outbox) == (1 if goes else 0)
        if goes:
            assert answer.json()["grants_permissions"] == sorted(asked)
            assert "/auth/invitation/" in mail.outbox[0].body
        transaction.set_rollback(True)


@given(printed=st.booleans(), strict=st.booleans(), again=st.booleans())
@example(printed=True, strict=True, again=True)
@example(printed=True, strict=False, again=False)
@example(printed=False, strict=True, again=True)
@example(printed=False, strict=True, again=False)
def test_a_link_is_answered_once_and_only_while_no_mail_is_sent(settings, printed, strict, again):
    kept = settings.EMAIL_BACKEND
    settings.EMAIL_BACKEND = CONSOLE if printed else kept
    try:
        with transaction.atomic():
            boss = person("boss@example.test", is_superuser=True, is_staff=True)
            asked = {"email": "new@example.test", "strict_to_email": strict}
            key = {"Idempotency-Key": str(uuid.uuid4())}
            route = api_path("invitations:invitations-list")

            def ask():
                return proven(boss).post(route, asked, content_type="application/json", headers=key)

            made = ask()

            assert made.status_code == 201
            assert made.json()["strict_to_email"] is strict
            assert ("link" in made.json()) == printed
            if printed:
                assert find(made.json()["link"].rsplit("/", 1)[1]) == DirectInvitation.objects.get()
            if again:
                retried = ask()
                assert retried.status_code == (409 if printed else 201)
                assert "link" not in retried.json()
            assert "link" not in proven(boss).get(route).json()["results"][0]
            transaction.set_rollback(True)
    finally:
        settings.EMAIL_BACKEND = kept


def _signup(client, email, handle):
    body = {"email": email, "password": PASSWORD, **signup_names(handle)}
{%- if cookiecutter.phone == "required" %}
    body["phone"] = "+14155550123"
{%- endif %}
    return Headless(client).call("POST", "account:signup", body)


@given(
    open_=st.booleans(),
    kind=st.sampled_from(["personal", "link", "none"]),
    strict=st.booleans(),
    same_address=st.booleans(),
    demoted=st.sampled_from([False, "demoted", "gone"]),
    lapsed=st.booleans(),
    switched_off=st.booleans(),
)
@example(open_=False, kind="personal", strict=True, same_address=True, demoted=False, lapsed=False, switched_off=False)
@example(open_=False, kind="link", strict=True, same_address=True, demoted=False, lapsed=False, switched_off=False)
@example(open_=False, kind="link", strict=True, same_address=True, demoted=False, lapsed=True, switched_off=False)
@example(open_=True, kind="personal", strict=True, same_address=False, demoted=False, lapsed=False, switched_off=False)
@example(
    open_=False, kind="personal", strict=True, same_address=True, demoted="demoted", lapsed=False, switched_off=False
)
@example(open_=False, kind="personal", strict=True, same_address=True, demoted="gone", lapsed=False, switched_off=False)
@example(open_=False, kind="personal", strict=True, same_address=True, demoted=False, lapsed=False, switched_off=True)
@example(open_=False, kind="personal", strict=True, same_address=True, demoted=False, lapsed=True, switched_off=False)
def test_signing_up_through_an_invitation_lets_in_whom_it_names_with_what_it_carries(
    settings, open_, kind, strict, same_address, demoted, lapsed, switched_off
):
    # Signups are rate limited per address and client, and every example signs up from the same one.
    cache.clear()
    with transaction.atomic():
        # Not open, the invitation is the only way in.
        SiteSettings.objects.create(signup_policy=SignupPolicy.OPEN if open_ else SignupPolicy.INVITATIONS)
        boss = person("boss@example.test", is_superuser=True, is_staff=True)
        token = None
        if kind == "personal":
            invitation, token = issue_direct_invitation(
                email="new@example.test",
                issued_by=boss,
                is_staff=True,
                permissions=rows([MANAGE]),
                strict_to_email=strict,
            )
            if lapsed:
                DirectInvitation.objects.filter(pk=invitation.pk).update(
                    expires_at=timezone.now() - timedelta(seconds=1)
                )
        elif kind == "link":
            token, token_hash = mint()
            expiry = timezone.now() + timedelta(days=1)
            link = PublicInvitation.objects.create(
                token_hash=token_hash, token=token, issued_by=boss, label="l", expires_at=expiry
            )
            if lapsed:
                # The database lets no expiry be moved into the past; time gets there by itself.
                with pgtrigger.ignore("invitations.PublicInvitation:refuse_an_expiry_in_the_past"):
                    PublicInvitation.objects.filter(pk=link.pk).update(expires_at=timezone.now() - timedelta(seconds=1))
        if demoted == "demoted":
            User.objects.filter(pk=boss.pk).update(is_superuser=False, is_staff=False)
        elif demoted == "gone":
            boss.delete()
        client = Client()
        claimed = (
            token is not None and client.post(api_path("invitations:invitation-tokens-claim", token)).status_code == 204
        )
        settings.INVITATIONS_ENABLED = not switched_off
        email = "new@example.test" if same_address else "other@example.test"

        _signup(client, email, "newcomer")

        # A demotion takes out what it carried, so the invitation no longer lets anybody in.
        open_invitation = claimed and not switched_off and (kind == "link" or not demoted)
        refused_address = open_invitation and kind == "personal" and strict and not same_address
        made = User.objects.filter(email=email).first()
        assert (made is not None) == ((open_ or open_invitation) and not refused_address)
        spent = made is not None and open_invitation
        if kind == "personal" and made is not None:
            assert made.is_staff == spent
            assert made.has_perm(Permission.USERS_MANAGE_USER) == spent
            assert DirectInvitation.objects.get().status == ("accepted" if spent else "pending")
        if kind == "link":
            assert PublicInvitationRedemption.objects.count() == (1 if spent else 0)
        settings.INVITATIONS_ENABLED = True
        transaction.set_rollback(True)


@given(
    label=st.text(st.characters(codec="ascii", categories=["L", "N"]), max_size=12),
    expires=st.sampled_from([None, -1, 1]),
    max_uses=st.one_of(st.none(), st.integers(min_value=-1, max_value=3)),
    names_issuer=st.booleans(),
    theirs=st.booleans(),
    used=st.booleans(),
)
@example(label="a", expires=-1, max_uses=None, names_issuer=False, theirs=False, used=False)
@example(label="a", expires=1, max_uses=1, names_issuer=True, theirs=True, used=True)
@example(label="a", expires=None, max_uses=None, names_issuer=True, theirs=False, used=False)
def test_a_join_link_is_made_named_used_revoked_and_deleted_only_as_it_allows(
    label, expires, max_uses, names_issuer, theirs, used
):
    with transaction.atomic():
        maker = person("maker@example.test", held=[LINKS])
        client = proven(maker)
        expires_at = None if expires is None else (timezone.now() + timedelta(days=expires)).isoformat()
        body = {"label": label, "expires_at": expires_at, "max_uses": max_uses, "names_issuer": names_issuer}

        made = client.post(api_path("invitations:join-links-list"), body, content_type="application/json")

        assert made.status_code == (201 if label and expires != -1 and (max_uses is None or max_uses >= 1) else 400)
        owner = person("other@example.test") if theirs else maker
        token, token_hash = mint()
        link = PublicInvitation.objects.create(token_hash=token_hash, token=token, issued_by=owner, label="x")
        if used:
            PublicInvitationRedemption.objects.create(invitation=link, user=person("used@example.test"))
        detail = api_path("invitations:join-links-detail", link.pk)
        named = client.patch(
            detail, {"names_issuer": names_issuer}, content_type="application/json", headers={"If-Match": "*"}
        )
        assert named.status_code == (400 if names_issuer and theirs else 200)
        seen = Client().get(api_path("invitations:invitation-tokens-detail", token)).json()
        named_by = maker.get_full_name() or maker.username or None
        assert seen["invited_by"] == (named_by if names_issuer and not theirs else None)
        for _ in range(2):
            # A proof is spent on the act it allowed, so each revoke brings its own; the second changes nothing.
            revoked = proven(maker).post(api_path("invitations:join-links-revoke", link.pk), headers={"If-Match": "*"})
            assert revoked.json()["is_revoked"] is True
        assert Client().get(api_path("invitations:invitation-tokens-detail", token)).status_code == 404
        deleted = client.delete(detail, headers={"If-Match": "*"})
        assert deleted.status_code == (400 if used else 204)
        transaction.set_rollback(True)


@given(answer=st.sampled_from(["decline", "withdraw", "claim signed in"]), personal=st.booleans())
def test_an_invitation_is_declined_by_its_holder_or_withdrawn_by_its_issuer_only_while_pending(answer, personal):
    with transaction.atomic():
        boss = person("boss@example.test", is_superuser=True, is_staff=True)
        if personal:
            invitation, token = issue_direct_invitation(email="new@example.test", issued_by=boss)
        else:
            token, token_hash = mint()
            PublicInvitation.objects.create(token_hash=token_hash, token=token, issued_by=boss, label="l")
        seen = Client().get(api_path("invitations:invitation-tokens-detail", token)).json()
        assert (seen["kind"], seen["email"]) == (("personal", "new@example.test") if personal else ("public", None))
        if answer == "decline":
            first = Client().post(api_path("invitations:invitation-tokens-decline", token))
            assert first.status_code == (204 if personal else 404)
            assert (find(token) is None) == personal
            if personal:
                # Answered, so kept: there is nothing left to withdraw.
                kept = proven(boss).delete(
                    api_path("invitations:invitations-detail", invitation.pk), headers={"If-Match": "*"}
                )
                assert kept.status_code == 400
        elif answer == "claim signed in":
            assert proven(boss).post(api_path("invitations:invitation-tokens-claim", token)).status_code == 403
        elif personal:
            withdrawn = proven(boss).delete(
                api_path("invitations:invitations-detail", invitation.pk), headers={"If-Match": "*"}
            )
            assert withdrawn.status_code == 204
            assert not DirectInvitation.objects.exists()
        transaction.set_rollback(True)


{%- if cookiecutter.social_login != "excluded" %}


@given(
    held=st.lists(st.sampled_from(["new@example.test", "NEW@example.test", "other@example.test", ""]), max_size=3),
    strict=st.booleans(),
    open_=st.booleans(),
    carried=st.booleans(),
)
def test_a_provider_signs_up_only_whom_a_carried_invitation_names(settings, held, strict, open_, carried):
    with transaction.atomic():
        # Not open, the invitation is the only way in.
        SiteSettings.objects.create(signup_policy=SignupPolicy.OPEN if open_ else SignupPolicy.INVITATIONS)
        boss = person("boss@example.test", is_superuser=True)
        _, token = issue_direct_invitation(email="new@example.test", issued_by=boss, strict_to_email=strict)
        request = RequestFactory().get("/")
        request.session = {SESSION_KEY: token} if carried else {}
        sociallogin = SimpleNamespace(
            email_addresses=[SimpleNamespace(email=address) for address in held[1:]],
            user=SimpleNamespace(email=held[0] if held else ""),
        )

        opens = SocialAccountAdapter().is_open_for_signup(request, sociallogin)

        named = "new@example.test" in {address.lower() for address in held}
        assert opens == ((not strict or named) if carried else open_)
        transaction.set_rollback(True)


@given(strict=st.booleans(), carried=st.booleans(), confirmed=st.booleans())
@example(strict=True, carried=True, confirmed=False)
def test_a_provider_signup_keeps_only_the_addresses_its_invitation_takes(strict, carried, confirmed):
    with transaction.atomic():
        boss = person("boss@example.test", is_superuser=True)
        _, token = issue_direct_invitation(email="new@example.test", issued_by=boss, strict_to_email=strict)
        request = RequestFactory().get("/")
        request.session = SessionStore()
        if carried:
            request.session[SESSION_KEY] = token
        sociallogin = SocialLogin(
            user=User(),
            account=SocialAccount(provider="github", uid="7"),
            email_addresses=[
                EmailAddress(email="own@example.test", verified=True, primary=True),
                EmailAddress(email="new@example.test", verified=confirmed),
            ],
        )
        adapter = SocialAccountAdapter()
        adapter.populate_user(request, sociallogin, {"email": "new@example.test"})

        user = adapter.save_user(request, sociallogin)

        kept = dict(EmailAddress.objects.filter(user=user).values_list("email", "verified"))
        others = {} if strict and carried else {"own@example.test": True}
        assert kept == {"new@example.test": confirmed, **others}
        transaction.set_rollback(True)
{%- endif %}


def test_each_kind_names_itself():
    boss = person("boss@example.test", is_superuser=True)
    invitation, _ = issue_direct_invitation(email="new@example.test", issued_by=boss)
    link = PublicInvitation.objects.create(token_hash=mint()[1], issued_by=boss, label="a link")
    assert (str(invitation), str(link)) == ("new@example.test (pending)", "a link")


@given(on=st.booleans(), route=st.sampled_from(["invitations:invitations-list", "invitations:join-links-list"]))
def test_nothing_is_served_while_invitations_are_off(settings, on, route):
    settings.INVITATIONS_ENABLED = on
    with transaction.atomic():
        boss = person("boss@example.test", is_superuser=True, is_staff=True)
        assert proven(boss).get(api_path(route)).status_code == (200 if on else 404)
        transaction.set_rollback(True)
    settings.INVITATIONS_ENABLED = True
