"""Addresses mail comes back from: what counts against one, what then skips it, and what makes us write to it again."""

import base64
import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta
from smtplib import SMTPDataError, SMTPRecipientsRefused, SMTPSenderRefused
from unittest.mock import patch

import pytest
from allauth.account.models import EmailAddress
from allauth.account.signals import email_confirmed
from django.core import mail
from django.utils import timezone
from isik.django.apps.accounts.deletion import delete_account
from isik.django.apps.inbound.swapping import get_inbound_event_model
from isik.django.apps.notifications.choices import DeliveryState
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.permissions.rows import rows_named
from isik.django.bounces import Bounce, BounceStage

from apps.common.links import api_path
from apps.notifications.kinds import DELETION_CANCELLED
from apps.notifications.models import Delivery, EmailDelivery
from apps.users.inactive_accounts import to_delete
from apps.users.models.refused_address import RefusedAddress
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.permissions import Permission
from apps.users.refused_addresses import forget, judged, note, refused_among
from apps.users.tasks.account_mail import send_account_mail
from conftest import deliver_waiting_notices


KEY = "a-key-of-the-mail-server"
REPORTS = api_path("notifications:mail-reports")
MINE = api_path("users:users-refused-email-try-mine-again")
SEND = "isik.django.apps.notifications.channels.email.EmailMultiAlternatives.send"


def _theirs(person):
    return api_path("users:users-refused-email-try-again", person.pk)


def _session_user(headless):
    return headless.call("GET", "account:current_session").json()["data"]["user"]


def _bounce(address="alice@example.test", code=550, enhanced="5.1.1", stage=BounceStage.RCPT_TO, **said):
    given = {"text": "No such user", "permanent": code >= 500, "when": timezone.now(), **said}
    return Bounce(address=address, stage=stage, code=code, enhanced=enhanced, **given)


def _refusal(address, reply=b"5.1.1 No such user", code=550):
    return SMTPRecipientsRefused({address: (code, reply)})


def _told(person):
    raise_notice(DELETION_CANCELLED, snapshot={"user": str(person.pk)})
    deliver_waiting_notices()


@pytest.fixture
def limit(settings):
    settings.UNCLEAR_BOUNCES = 3


@pytest.fixture
def refused(alice, limit):
    note(_bounce(alice.email), later=False)
    return RefusedAddress.objects.get()


@pytest.fixture
def manager(signed_in):
    signed_in.user_permissions.add(*rows_named([str(Permission.USERS_MANAGE_USER)]))
    return signed_in


@pytest.fixture
def bob(db):
    person = User.objects.create_user(email="bob@example.test")
    EmailAddress.objects.create(user=person, email=person.email, primary=True, verified=True)
    return person


@pytest.mark.parametrize(
    ("bounce", "verdict"),
    [
        *((_bounce(enhanced=status), True) for status in ("5.1.1", "5.1.2", "5.1.3", "5.1.6", "5.1.10", "5.2.1")),
        *((_bounce(enhanced=status), False) for status in ("5.0.0", "5.1.0", "5.1.4", "5.2.0", None)),
        # Full, a message too large, our sender, our server or our message at fault: nothing about the address.
        *((_bounce(enhanced=status), None) for status in ("5.2.2", "5.2.3", "5.1.8", "5.4.4", "5.7.1")),
        (_bounce(code=552, enhanced=None), None),
        (_bounce(code=450, enhanced="4.2.1"), None),
        (_bounce(stage=BounceStage.MAIL_FROM), None),
        (_bounce(stage=BounceStage.DATA), None),
    ],
)
def test_only_a_refusal_about_the_address_counts_against_it(bounce, verdict):
    assert judged(bounce) is verdict


@pytest.mark.django_db
class TestCounting:
    def test_an_address_that_does_not_exist_is_refused_at_once(self, alice, limit, logged):
        when = timezone.now() - timedelta(hours=1)
        note(_bounce("Alice@Example.test", text="x" * 1001, when=when), later=False)

        row = RefusedAddress.objects.get()
        assert (row.address, row.certain, row.refusals, row.reason, row.refused_at) == (
            "alice@example.test",
            True,
            1,
            "x" * 1000,
            when,
        )
        assert refused_among(["ALICE@example.test", "bob@example.test"]) == {"alice@example.test"}
        (line,) = [line for line in logged if line["event"] == "email.refused"]
        assert (line["reply"], line["enhanced"], line["certain"]) == (550, "5.1.1", True)
        assert "alice" not in json.dumps(line)

    def test_an_unclear_refusal_only_after_as_many_as_the_limit(self, alice, limit, settings):
        for _each in range(2):
            note(_bounce(enhanced="5.0.0"), later=False)
        assert refused_among([alice.email]) == set()

        # Held to the limit as it is now, whichever it was when they came.
        settings.UNCLEAR_BOUNCES = 2
        assert refused_among([alice.email]) == {alice.email}
        settings.UNCLEAR_BOUNCES = "site"
        assert refused_among([alice.email]) == set()
        site = SiteSettings.current()
        site.unclear_bounces = 1
        site.save()
        assert refused_among([alice.email]) == {alice.email}

    def test_a_later_unclear_one_leaves_it_certain(self, refused):
        when = timezone.now() + timedelta(hours=1)
        note(_bounce(enhanced="5.0.0", text="Rejected", when=when), later=False)

        refused.refresh_from_db()
        assert (refused.certain, refused.refusals, refused.reason) == (True, 2, "Rejected")
        assert refused.refused_at == when

    def test_a_certain_one_after_an_unclear_one_is_enough(self, alice, limit):
        note(_bounce(enhanced="5.0.0"), later=False)
        note(_bounce(), later=False)

        assert refused_among([alice.email]) == {alice.email}

    def test_a_refusal_not_about_it_counts_nothing(self, alice, logged):
        note(_bounce(enhanced="5.2.2"), later=False)

        assert not RefusedAddress.objects.exists()
        assert not [line for line in logged if line["event"] == "email.refused"]

    def test_an_address_of_no_account_is_not_kept(self, alice):
        note(_bounce("somebody@example.test"), later=False)

        assert not RefusedAddress.objects.exists()


@pytest.mark.django_db
class TestNotices:
    def test_a_refused_notice_ends_there_and_the_next_skips_email_alone(self, alice, bob, limit):
        with patch(SEND, side_effect=_refusal(alice.email)):
            _told(alice)
        assert Delivery.objects.get(channel="email").state == DeliveryState.ABANDONED

        _told(alice)
        _told(bob)

        assert Delivery.objects.filter(channel="email", email__address=alice.email).count() == 1
        assert Delivery.objects.filter(channel="inbox", inbox__user_id=str(alice.pk)).count() == 2
        assert [sent.to for sent in mail.outbox] == [[bob.email]]

    def test_what_somebody_asks_for_is_sent_all_the_same(self, alice, refused):
        send_account_mail("Reset", "text", "<html>", alice.email, "account/email/password_reset_key", str(alice.pk))

        assert [sent.to for sent in mail.outbox] == [[alice.email]]


@pytest.mark.django_db
@pytest.mark.usefixtures("retries_run_in_process", "limit")
class TestAccountMail:
    @pytest.mark.parametrize(
        ("error", "counted"),
        [
            (_refusal("alice@example.test"), 1),
            (SMTPSenderRefused(550, b"5.7.1 Not from you", "us@example.test"), 0),
            (SMTPDataError(554, b"5.6.0 Looks like spam"), 0),
        ],
    )
    @pytest.mark.parametrize("prefix", ["account/email/password_reset_key", None])
    def test_a_permanent_refusal_is_not_tried_again(self, alice, error, counted, prefix, logged):
        with patch("apps.users.tasks.account_mail.send_mail", side_effect=error) as send:
            result = send_account_mail.apply(("Reset", "text", "<html>", alice.email, prefix, str(alice.pk)))

        assert (result.state, send.call_count) == ("SUCCESS", 1)
        (line,) = [line for line in logged if line["event"] == "account_mail.refused"]
        assert (line["template"], line["error"]) == (prefix, type(error).__name__)
        # Mail sent unrecorded says nothing about whom it went to.
        assert RefusedAddress.objects.count() == (counted if prefix else 0)

    def test_one_for_now_is_tried_again(self, alice):
        later = _refusal(alice.email, b"4.2.1 Try later", 450)
        with patch("apps.users.tasks.account_mail.send_mail", side_effect=[later, None]) as send:
            result = send_account_mail.apply(
                ("Reset", "text", "<html>", alice.email, "account/email/password_reset_key", str(alice.pk))
            )

        assert (result.state, send.call_count) == ("SUCCESS", 2)
        assert not RefusedAddress.objects.exists()


@pytest.mark.django_db
class TestReports:
    """A mail server took the mail and reports later that it couldn't deliver it."""

    @pytest.fixture(autouse=True)
    def _a_key(self, settings, limit):
        settings.STALWART_WEBHOOK_KEY = KEY

    def _report(self, client, address, *, when=None, status="5.1.1", key=KEY):
        event = {
            "id": "1",
            "createdAt": (when or timezone.now()).astimezone(UTC).isoformat(),
            "type": "delivery.dsn-perm-fail",
            "data": {
                "to": address,
                "details": f"Unexpected response for RCPT TO:<{address}>: "
                f"Code: 550, Enhanced code: {status}, Message: No",
                "from": "us@example.test",
            },
        }
        body = json.dumps({"events": [event]}).encode()
        signed = base64.b64encode(hmac.new(key.encode(), body, hashlib.sha256).digest()).decode()
        return client.post(REPORTS, body, content_type="application/json", headers={"X-Signature": signed})

    def test_the_email_is_marked_returned_and_the_address_refused(self, client, alice):
        _told(alice)
        _told(alice)
        first, latest = Delivery.objects.filter(channel="email").order_by("sent_at")
        when = timezone.now()

        assert self._report(client, "Alice@example.test", when=when).status_code == 200

        assert EmailDelivery.objects.get(delivery=latest).returned_at == when
        assert EmailDelivery.objects.get(delivery=first).returned_at is None
        assert refused_among([alice.email]) == {alice.email}
        event = get_inbound_event_model().objects.get()
        assert (event.source, event.state, event.payload) == ("stalwart", "processed", None)

    def test_one_about_no_email_of_ours_is_nothing_to_us(self, client, alice):
        assert self._report(client, alice.email).status_code == 200

        assert not RefusedAddress.objects.exists()

    def test_nor_one_about_somebody_we_wrote_nothing_to(self, client, alice, bob):
        _told(alice)
        self._report(client, bob.email)

        assert not RefusedAddress.objects.exists()
        assert EmailDelivery.objects.get().returned_at is None

    def test_one_from_before_or_long_after_our_email_is_not_about_it(self, client, alice):
        _told(alice)
        sent_at = Delivery.objects.get(channel="email").sent_at

        self._report(client, alice.email, when=sent_at - timedelta(seconds=1))
        self._report(client, alice.email, when=sent_at + timedelta(days=7, seconds=1))
        assert not RefusedAddress.objects.exists()

        self._report(client, alice.email, when=sent_at + timedelta(days=7))
        assert RefusedAddress.objects.exists()

    def test_a_full_mailbox_returns_the_email_and_counts_nothing(self, client, alice):
        _told(alice)
        self._report(client, alice.email, status="5.2.2")

        assert EmailDelivery.objects.get().returned_at is not None
        assert not RefusedAddress.objects.exists()

    def test_a_report_of_a_delay_leaves_the_email_sent(self, alice):
        _told(alice)
        note(_bounce(alice.email, code=450, enhanced="4.2.1"), later=True)

        assert EmailDelivery.objects.get().returned_at is None

    def test_the_first_report_of_an_email_keeps_its_day(self, client, alice):
        _told(alice)
        when = timezone.now()
        self._report(client, alice.email, when=when)
        self._report(client, alice.email, when=when + timedelta(hours=1))

        assert EmailDelivery.objects.get().returned_at == when

    @pytest.mark.parametrize("ours", [KEY, ""])
    def test_one_not_signed_with_our_key_is_turned_away(self, client, alice, settings, ours):
        settings.STALWART_WEBHOOK_KEY = ours

        assert self._report(client, alice.email, key="another").status_code == 401
        assert self._report(client, alice.email, key="").status_code == 401
        assert not get_inbound_event_model().objects.exists()


@pytest.mark.django_db
class TestInactiveAccounts:
    @pytest.fixture
    def warned(self, alice, settings, limit):
        settings.INACTIVE_AFTER_DAYS, settings.INACTIVE_WARNING_DAYS, settings.DELETE_INACTIVE = 400, 20, True
        _told(alice)
        delivery = Delivery.objects.get(channel="email")
        today = timezone.localdate()
        ago = datetime.now(UTC) - timedelta(days=30)
        Delivery.objects.filter(pk=delivery.pk).update(sent_at=ago)
        User.objects.filter(pk=alice.pk).update(
            last_used_on=today - timedelta(days=500), inactivity_warning=delivery.notice_id
        )
        return alice

    def _due(self):
        # The warning's own day is test_inactive_accounts.py's.
        with patch("apps.users.inactive_accounts.Delivery.objects.filter", _without_the_day):
            return list(to_delete(timezone.localdate()))

    def test_nobody_is_deleted_whose_warning_came_back(self, warned):
        assert self._due() == [warned]

        EmailDelivery.objects.update(returned_at=timezone.now())
        assert self._due() == []

    def test_nor_anybody_whose_address_is_refused(self, warned):
        note(_bounce(warned.email), later=False)

        assert self._due() == []


_filter = Delivery.objects.filter


def _without_the_day(**wanted):
    wanted.pop("notice__snapshot__date__lte")
    return _filter(**wanted)


@pytest.mark.django_db
class TestWritingAgain:
    def test_the_person_is_told_and_says_it_is_right(self, client, headless, signed_in, refused, audited):
        assert _session_user(headless)["email_refused"] is True

        assert client.delete(MINE).status_code == 204

        assert not _session_user(headless).get("email_refused")
        assert refused_among([signed_in.email]) == set()
        (line,) = [line for line in audited if line["event"] == "email.tried_again"]
        assert (line["user"], line["by"]) == (str(signed_in.pk), str(signed_in.pk))

    def test_whoever_manages_accounts_sees_why_and_says_so_for_them(self, client, manager, bob, limit, audited):
        note(_bounce(bob.email), later=False)
        when = RefusedAddress.objects.get().refused_at
        read = client.get(api_path("users:users-detail", bob.pk)).json()
        assert (read["email_refused_at"], read["email_refused_reason"]) == (
            when.isoformat().replace("+00:00", "Z"),
            "No such user",
        )

        assert client.delete(_theirs(bob)).status_code == 204

        assert not RefusedAddress.objects.exists()
        (line,) = [line for line in audited if line["event"] == "email.tried_again"]
        assert (line["user"], line["by"]) == (str(bob.pk), str(manager.pk))

    def test_nobody_else_does(self, client, signed_in, bob, limit):
        note(_bounce(bob.email), later=False)
        assert client.delete(_theirs(bob)).status_code == 403
        client.logout()
        assert client.delete(MINE).status_code in (401, 403)

        assert RefusedAddress.objects.exists()

    def test_the_list_narrows_to_them_or_to_the_others(self, client, manager, bob, limit):
        note(_bounce(bob.email), later=False)
        people = api_path("users:users-list")

        def emails(wanted):
            return [row["email"] for row in client.get(people, {"email_refused": wanted}).json()["results"]]

        assert (emails("true"), emails("false")) == ([bob.email], [manager.email])

    def test_confirming_the_address_does_it(self, alice, refused):
        email_confirmed.send(sender=EmailAddress, email_address=EmailAddress.objects.get(user=alice))

        assert not RefusedAddress.objects.exists()

    def test_it_goes_with_the_address(self, alice, refused):
        delete_account(alice)

        assert not RefusedAddress.objects.exists()

    def test_forgetting_reads_any_case(self, refused):
        forget("Alice@Example.TEST")

        assert not RefusedAddress.objects.exists()
