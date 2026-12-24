"""The last email an account gets: from every way of deleting one, in its language, once the deletion commits."""

from datetime import date
from smtplib import SMTPRecipientsRefused, SMTPServerDisconnected
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from django.apps import apps
from django.conf import settings as project
from django.core import mail
from django.core.management import call_command
from django.db import transaction
from django.utils import timezone, translation
from isik.django.apps.accounts.deletion import delete_account

from apps.notifications.models import Delivery
from apps.users.account_deletion import delete_by_staff
from apps.users.deletion import DELETION_BACKENDS
from apps.users.models.user import User
from apps.users.tests.conftest import PASSWORD


@pytest.fixture(autouse=True)
def _on_a_day(monkeypatch):
    monkeypatch.setattr(
        "apps.users.account_deleted_mail.timezone", SimpleNamespace(localdate=lambda: date(2026, 12, 3))
    )


@pytest.fixture(params=sorted(DELETION_BACKENDS))
def mode(request, settings):
    accounts = {**settings.ISIK["DJANGO"]["ACCOUNTS"], "DELETION_BACKEND": DELETION_BACKENDS[request.param]}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "ACCOUNTS": accounts}}
    return request.param


@pytest.fixture
def root(db):
    return User.objects.create_user(email="root@example.test", password=PASSWORD, is_superuser=True)


@pytest.fixture
def bob(db):
    return User.objects.create_user(email="bob@example.test")


def _is_gone(person):
    return not User.objects.filter(pk=person.pk, email=person.email).exists()


def _due(*people):
    User.objects.filter(pk__in=[person.pk for person in people]).update(deletes_at=timezone.now())


def _by_the_sweep(client, headless, root, *people):
    _due(*people)
    call_command("delete_due_accounts")


def _by_staff_one_by_one(client, headless, root, *people):
    client.force_login(root)
    for person in people:
        headless.prove()
        assert client.delete(f"/v0/users/{person.pk}/account/").status_code == 204


def _by_staff_in_bulk(client, headless, root, *people):
    client.force_login(root)
    headless.prove()
    ids = {"ids": [str(person.pk) for person in people]}
    assert client.post("/v0/users/delete-accounts/", ids, "application/json").status_code == 204


@pytest.mark.django_db
@pytest.mark.parametrize("delete", [_by_the_sweep, _by_staff_one_by_one, _by_staff_in_bulk])
def test_everybody_deleted_is_told_once_at_the_address_they_had(client, headless, root, alice, bob, mode, delete):
    delete(client, headless, root, alice, bob)

    assert _is_gone(alice)
    assert _is_gone(bob)
    assert sorted(sent.to for sent in mail.outbox) == [[alice.email], [bob.email]]
    said = (
        f"Your {project.PROJECT_NAME} account was deleted on Dec. 3, 2026. "
        "This can't be undone, and you can't sign in to it again."
    )
    for sent in mail.outbox:
        html = sent.alternatives[0][0]
        assert sent.subject == "Your account is deleted"
        assert said in sent.body
        assert said in html
        assert "subscription" not in sent.body + html
        assert "http" not in sent.body


@pytest.mark.django_db
def test_nothing_is_sent_until_the_deletion_commits(alice, mode, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        delete_account(alice)
        assert mail.outbox == []

    assert [sent.to for sent in mail.outbox] == [["alice@example.test"]]


@pytest.mark.django_db
def test_a_deletion_rolled_back_tells_nobody(alice, bob, root, mode, django_capture_on_commit_callbacks):
    with (
        django_capture_on_commit_callbacks(execute=True),
        pytest.raises(RuntimeError, match="^refused$"),
        transaction.atomic(),
    ):
        delete_by_staff(alice, staff=root)
        delete_by_staff(bob, staff=root)
        raise RuntimeError("refused")

    assert User.objects.filter(email__in=["alice@example.test", "bob@example.test"]).count() == 2
    assert mail.outbox == []


@pytest.mark.django_db
def test_somebody_already_deleted_is_not_told_again(alice, mode):
    as_another_sweep_read_them = User.objects.get(pk=alice.pk)
    delete_account(alice)

    delete_account(as_another_sweep_read_them)
    # A tombstone is still on the people page, for staff to delete again.
    for tombstone in User.objects.filter(pk=as_another_sweep_read_them.pk):
        delete_account(tombstone)

    assert [sent.to for sent in mail.outbox] == [["alice@example.test"]]


@pytest.mark.django_db
@pytest.mark.usefixtures("a_second_language")
@pytest.mark.parametrize(("language", "day"), [("tr", "3 Aralık 2026"), ("", "Dec. 3, 2026")])
def test_it_is_in_their_language_or_the_projects_never_in_whoever_deletes_thems(alice, mode, settings, language, day):
    settings.LANGUAGE_CODE = "en"
    User.objects.filter(pk=alice.pk).update(language=language)

    with translation.override("en" if language else "tr"):
        delete_account(alice)

    (sent,) = mail.outbox
    assert day in sent.body
    assert day in sent.alternatives[0][0]


@pytest.mark.django_db
@pytest.mark.usefixtures("retries_run_in_process")
def test_a_refused_mail_leaves_the_account_deleted_and_the_address_out_of_the_logs(alice, mode, caplog, audited):
    refused = SMTPRecipientsRefused({alice.email: (550, b"unknown")})
    with patch("apps.users.tasks.account_mail.send_mail", side_effect=refused):
        delete_account(alice)

    assert not User.objects.filter(email="alice@example.test").exists()
    assert "SMTPRecipientsRefused" in caplog.text
    assert "alice@example.test" not in caplog.text + str(audited)


@pytest.mark.django_db
def test_a_queue_that_is_down_stops_neither_the_deletion_nor_the_next_one(
    alice, bob, mode, django_capture_on_commit_callbacks
):
    _due(alice, bob)
    with (
        patch("apps.users.account_deleted_mail.send_account_mail.delay", side_effect=ConnectionError) as queued,
        django_capture_on_commit_callbacks(execute=True),
    ):
        call_command("delete_due_accounts")

    assert queued.call_count == 2
    assert _is_gone(alice)
    assert _is_gone(bob)


@pytest.mark.django_db
@pytest.mark.usefixtures("retries_run_in_process")
def test_sent_on_a_second_try_it_leaves_the_address_in_no_record_of_what_was_sent(alice, mode, logged):
    with patch("apps.users.tasks.account_mail.send_mail", side_effect=[SMTPServerDisconnected("gone"), None]) as send:
        delete_account(alice)

    assert [call.args[3] for call in send.call_args_list] == [["alice@example.test"]] * 2
    for model in apps.get_app_config("notifications").get_models():
        assert "alice@example.test" not in str(list(model.objects.values())), model
    assert not Delivery.objects.exists()
    assert "account_mail.unrecorded" not in [line["event"] for line in logged]
