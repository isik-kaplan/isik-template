"""Whatever mail servers answer, in whatever order: our notices skip an address once it is known not to exist, or once
as many unclear refusals came as the limit, and write to it again only when somebody says so."""

import base64
import hashlib
import hmac
import json
from datetime import UTC, timedelta
from smtplib import SMTPRecipientsRefused
from unittest.mock import patch

import pytest
from allauth.account.models import EmailAddress
from allauth.account.signals import email_confirmed
from django.db import transaction
from django.test import Client, override_settings
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.bounces import Bounce, BounceStage

from apps.common.links import api_path
from apps.notifications.kinds import DELETION_CANCELLED
from apps.notifications.models import EmailDelivery
from apps.users.models.refused_address import RefusedAddress
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.refused_addresses import NO_SUCH_ADDRESS, UNCLEAR, note, refused_among
from apps.users.tasks.account_mail import send_account_mail
from conftest import deliver_waiting_notices


ADDRESS = "person@example.test"
KEY = "a-key-of-the-mail-server"
NEVER = ["5.2.2", "5.4.4", "5.7.1", "4.2.1"]
ANSWERS = st.sampled_from([*sorted(NO_SUCH_ADDRESS), *sorted(UNCLEAR), *NEVER, None])


def _person(**fields):
    person = User.objects.create_user(email=ADDRESS, **fields)
    EmailAddress.objects.create(user=person, email=ADDRESS, primary=True, verified=True)
    return person


def _bounce(enhanced, address=ADDRESS, stage=BounceStage.RCPT_TO):
    code = 450 if enhanced and enhanced.startswith("4") else 550
    return Bounce(
        address=address,
        stage=stage,
        code=code,
        enhanced=enhanced,
        text="What it said",
        permanent=code == 550,
        when=timezone.now(),
    )


def _skipped(answers, limit):
    unclear = sum(answer is None or answer in UNCLEAR for answer in answers)
    return any(answer in NO_SUCH_ADDRESS for answer in answers) or unclear >= limit


@pytest.mark.django_db
@given(answers=st.lists(ANSWERS, max_size=6), limit=st.integers(1, 5), staffs=st.booleans())
@example(answers=["5.1.1", "5.0.0"], limit=5, staffs=True)
@example(answers=["5.0.0", None, "5.2.2"], limit=2, staffs=True)
@example(answers=["5.0.0"], limit=2, staffs=False)
def test_notices_skip_exactly_an_address_that_is_gone_or_refused_as_often_as_the_limit(answers, limit, staffs):
    with transaction.atomic(), override_settings(UNCLEAR_BOUNCES="site" if staffs else limit):
        SiteSettings.objects.update_or_create(defaults={"unclear_bounces": limit if staffs else 20})
        _person()
        for answer in answers:
            note(_bounce(answer), later=False)
        # Another's address, and what isn't about an address, change nothing.
        note(_bounce("5.1.1", address="nobody@example.test"), later=False)
        note(_bounce("5.1.1", stage=BounceStage.DATA), later=False)

        assert refused_among([ADDRESS.upper(), "nobody@example.test"]) == (
            {ADDRESS} if _skipped(answers, limit) else set()
        )
        transaction.set_rollback(True)


WAYS = ["theirs", "staff", "confirmed", "removed"]


@pytest.mark.django_db
@given(way=st.sampled_from(WAYS))
@example(way="theirs")
@example(way="staff")
@example(way="confirmed")
@example(way="removed")
def test_somebody_saying_it_is_right_has_it_written_to_again(way):
    with transaction.atomic(), override_settings(UNCLEAR_BOUNCES=3):
        person = _person()
        note(_bounce("5.1.1"), later=False)
        client = Client()
        address = EmailAddress.objects.get()
        if way == "theirs":
            client.force_login(person)
            assert client.delete(api_path("users:users-refused-email-try-mine-again")).status_code == 204
        elif way == "staff":
            client.force_login(User.objects.create_superuser(username="boss", email="boss@example.test"))
            for wanted, found in [("true", [ADDRESS]), ("false", ["boss@example.test"])]:
                people = client.get(api_path("users:users-list"), {"email_refused": wanted}).json()["results"]
                assert [each["email"] for each in people] == found
            theirs = api_path("users:users-refused-email-try-again", person.pk)
            assert client.delete(theirs).status_code == 204
        elif way == "confirmed":
            email_confirmed.send(EmailAddress, request=None, email_address=address)
        else:
            address.delete()

        assert not RefusedAddress.objects.exists()
        transaction.set_rollback(True)


def _report(client, enhanced, when):
    event = {
        "id": "1",
        "createdAt": when.astimezone(UTC).isoformat(),
        "type": "delivery.dsn-perm-fail",
        "data": {
            "to": ADDRESS,
            "details": f"Unexpected response for RCPT TO:<{ADDRESS}>: Code: 550, Enhanced code: {enhanced}, Message: ",
            "from": "us@example.test",
        },
    }
    body = json.dumps({"events": [event]}).encode()
    signed = base64.b64encode(hmac.new(KEY.encode(), body, hashlib.sha256).digest()).decode()
    path = api_path("notifications:mail-reports")
    return client.post(path, body, content_type="application/json", headers={"X-Signature": signed})


@pytest.mark.django_db
@given(sent=st.booleans(), seconds=st.integers(-(8 * 86400), 8 * 86400), enhanced=st.sampled_from(["5.1.1", "5.2.2"]))
@example(sent=False, seconds=60, enhanced="5.1.1")
@example(sent=True, seconds=60, enhanced="5.1.1")
@example(sent=True, seconds=60, enhanced="5.2.2")
@example(sent=True, seconds=-60, enhanced="5.1.1")
def test_a_later_report_counts_only_for_an_email_we_sent_in_the_week_before(sent, seconds, enhanced):
    with transaction.atomic(), override_settings(UNCLEAR_BOUNCES=3, STALWART_WEBHOOK_KEY=KEY):
        person = _person()
        when = timezone.now()
        if sent:
            raise_notice(DELETION_CANCELLED, snapshot={"user": str(person.pk)})
            deliver_waiting_notices()
            when = EmailDelivery.objects.get().delivery.sent_at
        when += timedelta(seconds=seconds)

        assert _report(Client(), enhanced, when).status_code == 200

        ours = sent and 0 <= seconds <= 7 * 86400
        assert RefusedAddress.objects.exists() is (ours and enhanced == "5.1.1")
        assert EmailDelivery.objects.filter(returned_at__isnull=False).exists() is ours
        transaction.set_rollback(True)


@pytest.mark.django_db
@pytest.mark.usefixtures("retries_run_in_process")
@given(code=st.sampled_from([450, 550]))
@example(code=450)
@example(code=550)
def test_an_account_mail_is_tried_again_only_when_the_refusal_is_for_now(code):
    with transaction.atomic(), override_settings(UNCLEAR_BOUNCES=3):
        _person()
        refusal = SMTPRecipientsRefused({ADDRESS: (code, b"No")})
        with patch("apps.users.tasks.account_mail.send_mail", side_effect=[refusal, None]) as send:
            send_account_mail.apply(("Reset", "text", "<html>", ADDRESS, "account/email/password_reset_key"))

        assert send.call_count == (2 if code == 450 else 1)
        transaction.set_rollback(True)
