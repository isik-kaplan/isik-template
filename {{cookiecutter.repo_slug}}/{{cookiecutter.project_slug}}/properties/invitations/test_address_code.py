"""The code an invited address is confirmed by, through whatever its session and others do meanwhile."""

import re
from unittest.mock import patch
from urllib.parse import unquote

import pytest
from allauth.account.internal.flows.email_verification_by_code import (
    EMAIL_VERIFICATION_CODE_SESSION_KEY,
    EmailVerificationProcess,
)
from allauth.account.models import EmailAddress
from django.core import mail
from django.core.cache import cache
from django.db import transaction
from django.test import Client
from hypothesis import example, given
from hypothesis import strategies as st

from apps.invitations.services import issue_direct_invitation
from apps.invitations.tests.conftest import code_mailed, holding, sign_up_as_invited
from apps.users.models.group import Group
from apps.users.models.user import User
from apps.users.permissions import VOCABULARY, Permission
from apps.users.tests.conftest import PASSWORD, Headless


pytestmark = pytest.mark.django_db

VERIFY, RESEND = "account:verify_email", "account:resend_email_verification_code"
ADDRESS = "new@example.test"
TRIES, RESENDS = 3, 2


def signed_up(*, strict=True, sender=True, **grants):
    """A session that signed up through an invitation, its address still to be confirmed."""
    cache.clear()
    mail.outbox.clear()
    boss = User.objects.create_superuser(email="boss@example.test", password=PASSWORD, first_name="Boss")
    _, token = issue_direct_invitation(email=ADDRESS, issued_by=boss, strict_to_email=strict, **grants)
    if not sender:
        boss.delete()
    client = Client()
    headless = Headless(client)
    sign_up_as_invited(client, headless, token)
    return headless


def confirmed():
    return EmailAddress.objects.filter(email=ADDRESS, verified=True).exists()


@given(
    strict=st.booleans(),
    sender=st.booleans(),
    is_staff=st.booleans(),
    is_superuser=st.booleans(),
    groups=st.sets(st.sampled_from(["Support", "Editors & co"])),
    permissions=st.sets(st.sampled_from(sorted(VOCABULARY.by_name)), max_size=2),
)
@example(strict=True, sender=True, is_staff=True, is_superuser=False, groups={"Support"}, permissions=set())
@example(strict=True, sender=False, is_staff=False, is_superuser=False, groups=set(), permissions=set())
@example(strict=False, sender=True, is_staff=False, is_superuser=False, groups=set(), permissions=set())
def test_only_an_invitation_for_one_address_mails_a_code_and_says_what_it_gives(
    strict, sender, is_staff, is_superuser, groups, permissions
):
    # Only staff may be given the right to change what others may do.
    is_staff = is_staff or Permission.USERS_GRANT_RIGHTS in permissions
    # One that gives something dies with whoever sent it.
    sender = sender or bool(is_staff or is_superuser or groups or permissions)
    with transaction.atomic():
        headless = signed_up(
            strict=strict,
            sender=sender,
            is_staff=is_staff,
            is_superuser=is_superuser,
            groups=[Group.objects.create(name=name) for name in groups],
            permissions=holding(*permissions),
        )
        body = mail.outbox[-1].body
        asked = headless.call("GET", VERIFY)

        assert ("/auth/verify-email/" in body) == (not strict)
        assert asked.status_code == (200 if strict else 400)
        if not strict:
            key = unquote(re.search(r"/auth/verify-email/(\S+)", body)[1])
            url, headers = headless.url(VERIFY), {"x-email-verification-key": key}
            assert headless.client.get(url, HTTP_HOST=headless.host, headers=headers).status_code == 200
            headless.call("POST", VERIFY, {"key": key})
            assert confirmed()
        if strict:
            invited_by = asked.json()["data"]["invited_by"]
            assert (invited_by is not None) == sender
            gives = [f"The group {name}" for name in sorted(groups)]
            gives += [str(VOCABULARY.by_name[name].label) for name in permissions]
            if is_superuser or is_staff:
                gives.append("Superuser access" if is_superuser else "Staff access")
            listed = [line.strip()[2:] for line in body.splitlines() if line.strip().startswith("- ")]
            assert sorted(listed) == sorted(gives)
        transaction.set_rollback(True)


@given(
    acts=st.lists(
        st.sampled_from(["wrong", "resend", "lapse", "taken", "elsewhere", "login elsewhere"]),
        max_size=5,
    )
)
@example(acts=[])
@example(acts=["wrong", "wrong", "wrong"])
@example(acts=["resend", "resend", "resend"])
@example(acts=["lapse"])
@example(acts=["taken"])
@example(acts=["elsewhere", "login elsewhere"])
# The refused third leaves the limit on mails unspent, so the login elsewhere is mailed at once.
@example(acts=["resend", "resend", "resend", "login elsewhere"])
def test_the_latest_code_works_in_the_session_that_signed_up_until_it_is_over(acts):
    with transaction.atomic():
        headless = signed_up()
        code, wrong, resent, over, taken = code_mailed(), 0, 0, False, False
        for act in acts:
            if act == "wrong":
                answer = headless.call("POST", VERIFY, {"key": "nonsense"})
                assert answer.status_code == 400
                wrong += not over
                over = over or wrong == TRIES
            elif act == "resend":
                # Not held up by the limit on mails, which is another property's.
                cache.clear()
                answer = headless.call("POST", RESEND)
                allowed = not over and resent < RESENDS
                assert answer.status_code == (200 if allowed else 409)
                if allowed:
                    resent += 1
                    code = code_mailed()
            elif act == "lapse" and not over:
                session = headless.client.session
                session[EMAIL_VERIFICATION_CODE_SESSION_KEY]["at"] = 0
                session.save()
                assert headless.call("POST", VERIFY, {"key": code}).status_code == 409
                over = True
            elif act == "taken" and not taken:
                other = User.objects.create_user(email="other@example.test", password=PASSWORD)
                EmailAddress.objects.create(user=other, email=ADDRESS, verified=True, primary=False)
                taken = True
            elif act == "elsewhere":
                before = confirmed()
                assert Headless(Client()).call("POST", VERIFY, {"key": code}).status_code == 400
                assert confirmed() == before
            elif act == "login elsewhere" and not taken:
                # Within the limit on mails, so no code of its own goes out until it asks for one later.
                elsewhere, sent = Headless(Client()), len(mail.outbox)
                elsewhere.call("POST", "account:login", {"email": ADDRESS, "password": PASSWORD})
                assert elsewhere.call("GET", VERIFY).status_code == 200
                if len(mail.outbox) == sent:
                    assert elsewhere.call("POST", VERIFY, {"key": code}).status_code == 409
                    assert elsewhere.call("POST", RESEND).status_code == 429
                    cache.clear()
                    assert elsewhere.call("POST", RESEND).status_code == 200

        answer = headless.call("POST", VERIFY, {"key": code})

        if over:
            assert answer.status_code in (400, 409)
        else:
            assert answer.status_code == (400 if taken else 200)
        assert ("_auth_user_id" in headless.client.session) == (not over and not taken)
        assert confirmed() == (taken or not over)
        transaction.set_rollback(True)


@given(strict=st.booleans())
@example(strict=True)
def test_an_address_taken_at_the_last_moment_signs_nobody_in(strict):
    with transaction.atomic(), patch.object(EmailVerificationProcess, "finish", return_value=None):
        headless = signed_up(strict=strict)

        answer = headless.call("POST", VERIFY, {"key": code_mailed() if strict else "nonsense"})

        assert answer.status_code == (409 if strict else 400)
        assert "_auth_user_id" not in headless.client.session
        transaction.set_rollback(True)
