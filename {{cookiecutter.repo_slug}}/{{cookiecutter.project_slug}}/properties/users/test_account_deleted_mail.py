"""Whoever is really deleted is told once, at the address and in the language they had, however it is done."""

{% if cookiecutter.billing != "excluded" %}from datetime import timedelta
{% endif %}from smtplib import SMTPRecipientsRefused, SMTPServerDisconnected
from unittest.mock import patch

import pytest
from django.apps import apps
from django.conf import settings
from django.core import mail
from django.db import transaction
from django.test import override_settings
from django.utils import formats, timezone, translation
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.accounts.deletion import delete_account, sweep_deletions

{% if cookiecutter.billing != "excluded" %}from apps.billing.models import Subscription
{% endif %}from apps.users.account_deletion import delete_by_staff
from apps.users.deletion import DELETION_BACKENDS
from apps.users.models.user import User
from apps.users.tasks.account_mail import send_account_mail


MODES = st.sampled_from(sorted(DELETION_BACKENDS))


def deleting_by(mode):
    accounts = {**settings.ISIK["DJANGO"]["ACCOUNTS"], "DELETION_BACKEND": DELETION_BACKENDS[mode]}
    return override_settings(ISIK={**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "ACCOUNTS": accounts}})


def _swept(person, staff):
    User.objects.filter(pk=person.pk).update(deletes_at=timezone.now())
    sweep_deletions()


def _by_staff(person, staff):
    delete_by_staff(person, staff=staff)


@pytest.mark.django_db
@pytest.mark.usefixtures("a_second_language")
@pytest.mark.parametrize("delete", [_swept, _by_staff])
@example(mode="erase", language="tr", active="en", again=True)
@example(mode="anonymize", language="", active="tr", again=True)
@given(
    mode=MODES, language=st.sampled_from(["", "en", "tr"]), active=st.sampled_from(["en", "tr"]), again=st.booleans()
)
def test_a_deleted_person_is_told_once_in_their_own_language(settings, delete, mode, language, active, again):
    settings.LANGUAGE_CODE = "en"
    with transaction.atomic(), deleting_by(mode):
        mail.outbox.clear()
        staff = User.objects.create_user(email="staff@example.test")
        person = User.objects.create_user(email="person@example.test", language=language)

        with translation.override(active):
            delete(person, staff)
            # Read before the deletion, as another sweep would hold them; then whatever row is left.
            for left in [person, *User.objects.filter(pk=person.pk)] if again else []:
                delete_account(left)

        (sent,) = mail.outbox
        assert sent.to == ["person@example.test"]
        with translation.override(language or "en"):
            day = formats.date_format(timezone.localdate(), "DATE_FORMAT")
        assert day in sent.body
        assert day in sent.alternatives[0][0]
        for model in apps.get_app_config("notifications").get_models():
            assert "person@example.test" not in str(list(model.objects.values())), model
        transaction.set_rollback(True)
{%- if cookiecutter.billing != "excluded" %}


@pytest.mark.django_db
@example(mode="erase", renews=True, days_left=3)
@example(mode="anonymize", renews=True, days_left=-3)
@example(mode="erase", renews=False, days_left=3)
@given(mode=MODES, renews=st.booleans(), days_left=st.integers(-3, 3).filter(bool))
def test_the_store_is_mentioned_only_while_it_goes_on_charging(mode, renews, days_left):
    with transaction.atomic(), deleting_by(mode):
        mail.outbox.clear()
        person = User.objects.create_user(email="person@example.test")
        now = timezone.now()
        Subscription.objects.create(
            holder=person,
            reference="transaction-1",
            product="pro",
            renews=renews,
            in_trial=False,
            billing_issue=False,
            expires_at=now + timedelta(days=days_left),
            last_event_at=now,
        )

        delete_account(person)

        (sent,) = mail.outbox
        charging = renews and days_left > 0
        warning = "keeps charging you until you cancel it there"
        assert (warning in sent.body, warning in sent.alternatives[0][0]) == (charging, charging)
        transaction.set_rollback(True)
{%- endif %}


@pytest.mark.django_db
@example(mode="erase", committed=False)
@example(mode="anonymize", committed=True)
@given(mode=MODES, committed=st.booleans())
def test_only_a_deletion_that_commits_is_told_of(django_capture_on_commit_callbacks, mode, committed):
    with transaction.atomic(), deleting_by(mode):
        mail.outbox.clear()
        person = User.objects.create_user(email="person@example.test")

        with django_capture_on_commit_callbacks(execute=True), transaction.atomic():
            delete_account(person)
            transaction.set_rollback(not committed)

        assert [sent.to for sent in mail.outbox] == ([["person@example.test"]] if committed else [])
        assert User.objects.filter(email="person@example.test").exists() is not committed
        transaction.set_rollback(True)


@pytest.mark.django_db
@pytest.mark.usefixtures("retries_run_in_process")
@given(name=st.text(alphabet="abcdefghij", min_size=1, max_size=10), refused=st.booleans())
@example(name="jane", refused=True)
@example(name="jane", refused=False)
def test_a_mail_that_fails_never_says_whose_it_was(name, refused):
    recipient = f"{name}@example.test"
    failure = SMTPRecipientsRefused({recipient: (550, b"unknown")}) if refused else SMTPServerDisconnected("gone")
    with transaction.atomic(), patch("apps.users.tasks.account_mail.send_mail", side_effect=failure):
        result = send_account_mail.apply(("Subject", "text", "<p>html</p>", recipient))

        assert str(result.result).startswith(f"{type(failure).__name__}: ")
        assert recipient not in str(result.result) + result.traceback
        transaction.set_rollback(True)
