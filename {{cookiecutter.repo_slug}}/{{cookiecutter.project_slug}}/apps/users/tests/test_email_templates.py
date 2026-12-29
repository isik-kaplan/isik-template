{% if cookiecutter.social_login != "excluded" -%}
from types import SimpleNamespace

{% endif -%}
import pytest
from django.conf import settings
from django.core import mail
{%- if cookiecutter.phone == "required" %}
from isik.django import sms
{%- endif %}

from apps.common.email import mjml_template, text_template
from apps.users.models.user import User
from apps.users.tests.conftest import signup_names


# Every flow, including ones current settings never reach (login_code, password_reset_code).
FLOWS = [
    "account_already_exists",
    "account_deleted",
    "email_changed",
    "email_confirm",
    "email_confirmation_signup",
    "email_confirmation",
    "email_deleted",
    "login_code",
    "password_changed",
    "password_reset_key",
    "password_reset_code",
    "password_reset",
    "password_set",
    "unknown_account",
]

{%- if cookiecutter.social_login != "excluded" %}

# allauth sends these itself, so a missing one fails mid-request in production.
SOCIAL_FLOWS = [
    "account_connected",
    "account_disconnected",
]
{%- endif %}

MFA_FLOWS = [
    "recovery_codes_generated",
    "totp_activated",
    "totp_deactivated",
    "webauthn_added",
    "webauthn_removed",
]

DUMMY_CONTEXT = {
    "email": "someone@example.test",
    "password_reset_url": "https://example.test/reset",
    "username": "alice",
    "code": "123456",
    "activate_url": "https://example.test/activate",
    "from_email": "old@example.test",
    "to_email": "new@example.test",
    "deleted_email": "gone@example.test",
    "signup_url": "https://example.test/signup",
    "ip": "127.0.0.1",
    "user_agent": "pytest",
    "timestamp": "2026-01-01T00:00:00Z",
}


@pytest.mark.django_db
@pytest.mark.parametrize("flow", FLOWS)
def test_every_ported_flow_renders(flow):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    context = {**DUMMY_CONTEXT, "user": user}

    html = mjml_template(f"account/email/{flow}/message.html", context, None)
    text = text_template(f"account/email/{flow}/message.txt", context, None)
    subject = text_template(f"account/email/{flow}/subject.txt", context, None).strip()

    assert "<html" in html.lower() or "!doctype" in html.lower()
    assert text.strip()
    assert subject

{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.django_db
@pytest.mark.parametrize("flow", SOCIAL_FLOWS)
def test_every_ported_social_flow_renders(flow):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    context = {**DUMMY_CONTEXT, "user": user, "provider": SimpleNamespace(name="Google")}

    html = mjml_template(f"socialaccount/email/{flow}/message.html", context, None)
    text = text_template(f"socialaccount/email/{flow}/message.txt", context, None)
    subject = text_template(f"socialaccount/email/{flow}/subject.txt", context, None).strip()

    assert "<html" in html.lower() or "!doctype" in html.lower()
    assert text.strip()
    assert subject
{%- endif %}


@pytest.mark.django_db
@pytest.mark.parametrize("flow", MFA_FLOWS)
def test_every_mfa_flow_renders(flow):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    context = {**DUMMY_CONTEXT, "user": user}

    html = mjml_template(f"mfa/email/{flow}/message.html", context, None)
    text = text_template(f"mfa/email/{flow}/message.txt", context, None)
    subject = text_template(f"mfa/email/{flow}/subject.txt", context, None).strip()

    assert "<html" in html.lower() or "!doctype" in html.lower()
    assert text.strip()
    assert subject


@pytest.mark.django_db
def test_signup_sends_a_real_confirmation_email(client):
    """Proves email_folder matches allauth's own template_prefix shape."""
    host = f"auth.{settings.PARENT_HOST}"
    client.get("/v0/browser/auth/session", HTTP_HOST=host)
    client.post(
        "/v0/browser/auth/signup",
        data={
            **signup_names("newuser"),
            "email": "newuser@example.test",
{%- if cookiecutter.phone == "required" %}
            "phone": "+14155550123",
{%- endif %}
            "password": "correct-horse-battery-staple",
        },
        content_type="application/json",
        HTTP_HOST=host,
        HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
    )
{%- if cookiecutter.phone == "required" %}
    # The address is confirmed once the number is.
    client.post(
        "/v0/browser/auth/phone/verify",
        data={"code": sms.outbox[0].body.split(" ")[0]},
        content_type="application/json",
        HTTP_HOST=host,
        HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
    )
{%- endif %}

    assert len(mail.outbox) == 1
    sent = mail.outbox[0]
    assert sent.to == ["newuser@example.test"]
    assert sent.subject
    assert sent.alternatives
    html_body = sent.alternatives[0][0]
    assert "<html" in html_body.lower() or "!doctype" in html_body.lower()


@pytest.mark.django_db
def test_password_reset_request_sends_the_reset_key_email(client):
    user = User.objects.create_user(username="alice", email="alice@example.test", password="x")
    host = f"auth.{settings.PARENT_HOST}"

    client.get("/v0/browser/auth/session", HTTP_HOST=host)
    client.post(
        "/v0/browser/auth/password/request",
        data={"email": user.email},
        content_type="application/json",
        HTTP_HOST=host,
        HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
    )

    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == [user.email]


HOSTILE = '<a href="https://evil.test">press</a>'
TEMPLATES = settings.BASE_DIR / "templates"
HTML_MAILS = sorted(str(path.relative_to(TEMPLATES)) for path in TEMPLATES.glob("*/email/*/message.html"))


@pytest.mark.parametrize("template", HTML_MAILS)
def test_nothing_from_outside_reaches_a_mail_as_html(template):
    names = [*DUMMY_CONTEXT, "invited_by", "invitation_url", "expires_at", "site_name", "site_url"]
    context = {**dict.fromkeys(names, HOSTILE), "user": User(username=HOSTILE), "provider": {"name": HOSTILE}}

    assert '<a href="https://evil.test"' not in mjml_template(template, context, None)


@pytest.mark.parametrize(
    ("template", "name"),
    [
        ("account/email/password_changed/message.html", "user_agent"),
        ("account/email/unknown_account/message.html", "email"),
{%- if cookiecutter.invitations != "excluded" %}
        ("invitations/email/direct_invitation/message.html", "invited_by"),
{%- endif %}
    ],
)
def test_what_came_from_outside_is_shown_as_it_was_typed(template, name):
    assert "&lt;a href=&quot;https://evil.test&quot;&gt;press" in mjml_template(template, {name: HOSTILE}, None)
