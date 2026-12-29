import time
from datetime import UTC{% if cookiecutter.social_login != "excluded" %}, date{% endif %}, datetime
{%- if cookiecutter.social_login != "excluded" %}
from datetime import timezone as dt_timezone
{%- endif %}
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from allauth.account.models import EmailAddress
from allauth.core.context import request_context
{%- if cookiecutter.social_login != "excluded" %}
from django.contrib.auth import get_user_model
{%- endif %}
from django.contrib.sessions.backends.db import SessionStore
from django.core import mail
from django.test import RequestFactory
from django.utils import translation

from apps.notifications.models import Notice
from apps.users.adapters.account import AccountAdapter
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.adapters.social_account import SocialAccountAdapter
{%- endif %}
from conftest import give_authentication_records


@pytest.mark.django_db
def test_send_mail_renders_with_the_request_bound_by_allauth_and_leaves_the_sending_to_a_task():
    request = RequestFactory().get("/", HTTP_HOST="auth.example.test")

    with (
        request_context(request),
        patch("apps.users.adapters.account.mjml_template", return_value="<html>body</html>") as mjml,
        patch("apps.users.adapters.account.text_template", side_effect=["text body", "  Subject line  \n"]) as text,
        patch("apps.users.adapters.account.send_account_mail") as task,
        patch("apps.users.tasks.account_mail.send_mail") as smtp,
    ):
        AccountAdapter().send_mail("account/email/email_confirmation", "jane@example.test", {"key": "abc"})

    smtp.assert_not_called()
    mjml.assert_called_once_with(
        "account/email/email_confirmation/message.html", {"key": "abc", "email": "jane@example.test"}, request
    )
    assert text.call_args_list == [
        (("account/email/email_confirmation/message.txt", {"key": "abc", "email": "jane@example.test"}, request),),
        (("account/email/email_confirmation/subject.txt", {"key": "abc", "email": "jane@example.test"}, request),),
    ]
    task.delay.assert_called_once_with(
        "Subject line", "text body", "<html>body</html>", "jane@example.test", "account/email/email_confirmation", None
    )


@pytest.mark.django_db
def test_a_change_to_the_account_lands_in_its_owners_inbox_beside_the_mail(alice):
    with (
        request_context(RequestFactory().get("/")),
        patch("apps.users.adapters.account.send_account_mail") as task,
    ):
        AccountAdapter().send_mail("account/email/password_changed", alice.email, {"user": alice})

    assert task.delay.call_args.args[4:] == ("account/email/password_changed", str(alice.pk))
    (notice,) = Notice.objects.all()
    assert (notice.kind.name, notice.variant, notice.snapshot) == (
        "account_changed",
        "password_changed",
        {"user": str(alice.pk)},
    )


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("zone", "said"),
    [("", "Date: Jan. 1, 2031, 10:30 p.m. UTC"), ("Asia/Tokyo", "Date: Jan. 2, 2031, 7:30 a.m. Asia/Tokyo")],
)
def test_what_allauth_mails_about_an_account_says_when_in_its_owners_time_and_reaches_their_inbox(alice, zone, said):
    alice.time_zone = zone
    EmailAddress.objects.update_or_create(user=alice, email=alice.email, defaults={"primary": True, "verified": True})
    at = datetime(2031, 1, 1, 22, 30, tzinfo=UTC)
    with (
        request_context(RequestFactory().get("/", HTTP_USER_AGENT="a browser")),
        patch("apps.users.adapters.account.send_account_mail") as task,
        patch("allauth.account.adapter.timezone.now", return_value=at),
    ):
        AccountAdapter().send_notification_mail("account/email/password_changed", alice)

    _, text, html, to, _, user_id = task.delay.call_args.args
    assert said in text and said in html
    assert (to, user_id) == (alice.email, str(alice.pk))
    assert Notice.objects.get().variant == "password_changed"


@pytest.mark.django_db
def test_what_allauth_mails_to_an_address_of_its_own_goes_there(alice):
    with (
        request_context(RequestFactory().get("/", HTTP_USER_AGENT="a browser")),
        patch("apps.users.adapters.account.send_account_mail") as task,
    ):
        AccountAdapter().send_notification_mail(
            "account/email/email_changed", alice, {"from_email": "old", "to_email": "new"}, "old@example.test"
        )

    assert task.delay.call_args.args[3] == "old@example.test"


@pytest.mark.django_db
def test_a_mail_about_nobody_gives_its_time_in_utc():
    context = {"timestamp": datetime(2031, 1, 1, 22, 30, tzinfo=UTC), "ip": "192.0.2.1", "user_agent": "a browser"}
    with (
        request_context(RequestFactory().get("/")),
        patch("apps.users.adapters.account.send_account_mail") as task,
    ):
        AccountAdapter().send_mail("account/email/password_changed", "nobody@example.test", context)

    assert "Date: Jan. 1, 2031, 10:30 p.m. UTC" in task.delay.call_args.args[1]


@pytest.mark.django_db
def test_a_mail_that_changes_nothing_raises_no_notice(alice):
    with request_context(RequestFactory().get("/")), patch("apps.users.adapters.account.send_account_mail"):
        AccountAdapter().send_mail("account/email/password_reset_key", alice.email, {"user": alice, "key": "abc"})

    assert not Notice.objects.exists()


def _languages_a_mail_renders_in(user):
    seen = []

    def render(*args):
        seen.append(translation.get_language())
        return "rendered"

    with (
        request_context(RequestFactory().get("/")),
        patch("apps.users.adapters.account.mjml_template", side_effect=render),
        patch("apps.users.adapters.account.text_template", side_effect=render),
        patch("apps.users.adapters.account.send_account_mail"),
    ):
        AccountAdapter().send_mail("account/email/email_confirmation", "jane@example.test", {"user": user})
    return set(seen)


@pytest.mark.django_db
def test_send_mail_renders_in_the_recipients_own_language(settings):
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]

    with translation.override("en"):
        assert _languages_a_mail_renders_in(SimpleNamespace(pk=None, language="tr")) == {"tr"}
        assert translation.get_language() == "en", "the sender's language has to come back afterwards"


@pytest.mark.django_db
def test_send_mail_to_someone_with_no_choice_keeps_the_active_language(settings):
    """Somebody signing up chose nothing yet, and the request they are making is in their browser's."""
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]

    with translation.override("tr"):
        assert _languages_a_mail_renders_in(SimpleNamespace(pk=None, language="")) == {"tr"}


@pytest.mark.django_db
def test_mail_waits_for_the_transaction_that_asked_for_it(django_capture_on_commit_callbacks):
    """Mail cannot be rolled back, so a request that fails after asking for one must send nothing."""
    request = RequestFactory().get("/", HTTP_HOST="auth.example.test")

    with (
        request_context(request),
        patch("apps.users.adapters.account.mjml_template", return_value="<html>body</html>"),
        patch("apps.users.adapters.account.text_template", side_effect=["text body", "Subject line"]),
    ):
        with django_capture_on_commit_callbacks(execute=True):
            AccountAdapter().send_mail("account/email/email_confirmation", "jane@example.test", {"key": "abc"})
            assert mail.outbox == []

    (sent,) = mail.outbox
    assert sent.to == ["jane@example.test"]

{%- if cookiecutter.social_login != "excluded" %}


def test_populate_user_gives_the_unsaved_user_a_real_timestamp_not_the_db_default_sentinel():
    user = get_user_model()()
    sociallogin = SimpleNamespace(user=user)
    fixed_now = datetime(2024, 1, 1, tzinfo=dt_timezone.utc)

    with patch("isik.django.apps.common.db.orm.timezone.now", return_value=fixed_now):
        result = SocialAccountAdapter().populate_user(None, sociallogin, {})

    assert result is user
    assert user.created_at == fixed_now
    assert user.updated_at == fixed_now
    # A date and no more: allauth keeps this user in the session, and reads a time back as no date at all.
    assert user.last_used_on == date(2024, 1, 1)
    assert not isinstance(user.last_used_on, datetime)
{%- endif %}


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("required", "proven", "asked"), [(False, False, False), (True, False, True), (True, True, False)]
)
def test_allauths_own_check_asks_only_until_a_required_proof_is_given(settings, alice, required, proven, asked):
    settings.ACCOUNT_REAUTHENTICATION_REQUIRED = required
    request = RequestFactory().get("/")
    request.user, request.session = alice, SessionStore()
    # A provider's proof, which allauth's own reading would never count.
    proof = {"method": "socialaccount", "at": time.time(), "reauthenticated": True, "provider": "openid_connect"}
    give_authentication_records(request.session, alice, [proof] if proven else [])

    with request_context(request):
        assert AccountAdapter(request).is_reauthentication_required(app="allauth.account") is asked


def test_outside_any_request_allauths_own_check_still_asks_for_a_proof(settings):
    # A task or a shell has no request in allauth's context, which reads as no proof rather than an error.
    settings.ACCOUNT_REAUTHENTICATION_REQUIRED = True

    assert AccountAdapter().is_reauthentication_required(app="allauth.account") is True
