"""An address an invitation was sent to alone is confirmed by a code, in the session that signed up, and by no link."""

import pytest
from allauth.account.internal.flows import email_verification_by_code
from allauth.account.models import EmailAddress, EmailConfirmationHMAC
from django.core import mail
from django.core.cache import cache
from django.test import Client

from apps.common.links import auth_path
from apps.invitations.address_code import EMAIL_VERIFICATION_CODE_SESSION_KEY
from apps.invitations.models import DirectInvitation
from apps.invitations.tests.conftest import code_mailed, {% if cookiecutter.phone == "required" %}code_texted, {% endif %}holding, invited, sign_up_as_invited, signing_up
from apps.notifications.models import Delivery
from apps.users.models.group import Group
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.tests.conftest import PASSWORD, Headless


pytestmark = pytest.mark.django_db

VERIFY, RESEND = "account:verify_email", "account:resend_email_verification_code"


@pytest.fixture
def waiting(client, headless, boss):
    """Somebody who signed up through their invitation and was mailed a code, whatever others have confirmed."""
    EmailAddress.objects.create(user=boss, email=boss.email, verified=True, primary=True)
    _, token = invited(boss, is_staff=True)
    sign_up_as_invited(client, headless, token)
    return headless


def confirmed():
    return EmailAddress.objects.get(email="new@example.test").verified


def test_the_code_signs_in_whoever_signed_up(client, waiting):
    answer = waiting.call("POST", VERIFY, {"key": code_mailed()})

    assert (answer.status_code, confirmed()) == (200, True)
    assert client.session["_auth_user_id"] == str(User.objects.get(email="new@example.test").pk)
    assert EMAIL_VERIFICATION_CODE_SESSION_KEY not in client.session


def test_the_mail_holds_a_code_and_no_link(client, headless, boss):
    group = Group.objects.create(name="Support & co")
    _, token = invited(boss, is_staff=True, permissions=holding(Permission.USERS_MANAGE_USER), groups=[group])

    sign_up_as_invited(client, headless, token)

    (sent,) = mail.outbox
    assert sent.to == ["new@example.test"]
    assert "Your code to join" in sent.subject
    assert "Somebody is accepting the invitation boss sent you to" in sent.body
    assert "/auth/" not in sent.body
    for line in ("- Staff access", "- The group Support & co", "- See everybody's account, and activate or"):
        assert line in sent.body
    assert "Superuser" not in sent.body


def test_the_mail_says_nothing_of_rights_or_a_sender_there_are_none_of(client, headless, boss):
    _, token = invited(boss)
    boss.delete()

    sign_up_as_invited(client, headless, token)

    assert "Somebody is accepting your invitation to" in mail.outbox[0].body
    assert "arrive with" not in mail.outbox[0].body


def test_the_session_waiting_is_told_whose_code_it_is(waiting):
    answer = waiting.call("GET", VERIFY)

    assert answer.json() == {
        "status": 200,
        "data": {"email": "new@example.test", "invited_by": "boss"},
        "meta": {"is_authenticating": True},
    }


@pytest.mark.usefixtures("waiting")
def test_the_mail_is_recorded_as_sent_to_that_account():
    delivery = Delivery.objects.get()

    assert delivery.notice.kind.name == "mail_address_code"
    assert delivery.email.user_id == str(User.objects.get(email="new@example.test").pk)


def test_the_code_works_in_no_other_session(waiting):
    elsewhere = Headless(Client())

    answer = elsewhere.call("POST", VERIFY, {"key": code_mailed()})

    assert (answer.status_code, confirmed()) == (400, False)
    assert elsewhere.call("GET", VERIFY).status_code == 400


def test_three_wrong_codes_end_it(waiting):
    code = code_mailed()

    answers = [waiting.call("POST", VERIFY, {"key": "nonsense"}).status_code for _ in range(3)]

    assert answers == [400, 400, 400]
    # Nothing is waiting any more, so the code is read as a link's key.
    assert waiting.call("POST", VERIFY, {"key": code}).status_code == 400
    assert not confirmed()


def test_a_code_that_lapsed_confirms_nothing(waiting, monkeypatch):
    code = code_mailed()
    monkeypatch.setattr(email_verification_by_code.EmailVerificationProcess, "is_valid", lambda self: False)

    assert waiting.call("POST", VERIFY, {"key": code}).status_code == 409
    assert not confirmed()


def test_an_address_confirmed_elsewhere_meanwhile_signs_nobody_in(client, waiting, monkeypatch):
    monkeypatch.setattr(email_verification_by_code.EmailVerificationProcess, "finish", lambda self: None)

    assert waiting.call("POST", VERIFY, {"key": code_mailed()}).status_code == 409
    assert "_auth_user_id" not in client.session


def test_another_code_replaces_the_first_and_twice_is_enough(waiting):
    first = code_mailed()

    assert waiting.call("POST", RESEND).status_code == 200
    second = code_mailed()
    assert waiting.call("POST", VERIFY, {"key": first}).status_code == 400
    assert waiting.call("POST", RESEND).status_code == 200
    assert waiting.call("POST", RESEND).status_code == 409

    assert len({first, second, code_mailed()}) == 3
    assert waiting.call("POST", VERIFY, {"key": code_mailed()}).status_code == 200


@pytest.mark.usefixtures("waiting")
def test_signing_in_elsewhere_asks_for_a_code_of_its_own(settings):
    # A mail went out a moment ago, so the limit holds the next one back; the session still waits for a code.
    settings.ACCOUNT_RATE_LIMITS = {}
    cache.clear()
    first = code_mailed()
    credentials = {"email": "new@example.test", "password": PASSWORD}
    elsewhere, third = Headless(Client()), Headless(Client())

    assert elsewhere.call("POST", "account:login", credentials).status_code == 401
    assert code_mailed() != first
    assert third.call("POST", "account:login", credentials).status_code == 401
    assert len(mail.outbox) == 2

    assert third.call("GET", VERIFY).status_code == 200
    assert third.call("POST", VERIFY, {"key": code_mailed()}).status_code == 409
    assert third.call("POST", RESEND).status_code == 429
    cache.clear()
    assert third.call("POST", RESEND).status_code == 200
    assert third.call("POST", VERIFY, {"key": code_mailed()}).status_code == 200


def test_everybody_else_is_mailed_a_link(client, headless, boss):
    # Somebody else's own invitation, still to be confirmed, makes no difference.
    theirs, _ = invited(boss, email="other@example.test")
    other = User.objects.create_user(email="other@example.test", password=PASSWORD)
    DirectInvitation.objects.filter(pk=theirs.pk).update(accepted_by=other, status="accepted")
    _, token = invited(boss, strict_to_email=False)

    sign_up_as_invited(client, headless, token)

    assert "/auth/verify-email/" in mail.outbox[0].body
    assert Delivery.objects.get().notice.kind.name == "mail_email_confirmation_signup"
    address = EmailAddress.objects.get(email="new@example.test")
    key = EmailConfirmationHMAC.create(address).key
    shown = client.get(headless.url(VERIFY), HTTP_HOST=headless.host, headers={"x-email-verification-key": key})
    assert shown.json()["data"]["email"] == "new@example.test"
    assert headless.call("POST", RESEND).status_code == 409
    assert headless.call("POST", VERIFY, {"key": key}).status_code == 401
    assert confirmed()


def test_an_address_added_once_somebody_is_in_is_confirmed_by_link(client, waiting):
    waiting.call("POST", VERIFY, {"key": code_mailed()})
    mail.outbox.clear()

    waiting.prove()
    waiting.call("POST", "account:manage_email", {"email": "second@example.test"})

    assert "/auth/verify-email/" in mail.outbox[-1].body


def test_the_app_confirms_by_the_session_it_signed_up_with(boss, settings):
    _, token = invited(boss)
    client, host = Client(), f"auth.{settings.PARENT_HOST}"

    def call(name, body, **headers):
        return client.post(
            auth_path(f"headless:app:{name}"),
            body,
            content_type="application/json",
            HTTP_HOST=host,
            headers=headers,
        )

    made = call("account:signup", signing_up("new@example.test"), **{"X-Invitation-Token": token})
    session = {"X-Session-Token": made.json()["meta"]["session_token"]}
{%- if cookiecutter.phone == "required" %}
    call("account:verify_phone", {"code": code_texted()}, **session)
{%- endif %}

    answer = call(VERIFY, {"key": code_mailed()}, **session)

    assert (answer.status_code, confirmed()) == (200, True)
