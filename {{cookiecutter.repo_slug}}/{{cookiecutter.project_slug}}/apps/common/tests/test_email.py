from unittest.mock import patch

import pytest
from django.conf import settings
from django.test import RequestFactory

from apps.common.email import mail_goes_to_the_console, mjml_template, notice_email_context, text_template


def test_mjml_template_adds_site_name_and_the_stored_domain():
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{settings.PARENT_HOST}")

    with patch("apps.common.email._mjml_template") as mocked:
        mjml_template("some/template.html", {"extra": "value"}, request)

    mocked.assert_called_once_with(
        "some/template.html",
        {"site_name": settings.PROJECT_NAME, "site_url": settings.PARENT_HOST, "extra": "value"},
        request,
    )


def test_text_template_adds_site_name_and_the_stored_domain():
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{settings.PARENT_HOST}")

    with patch("apps.common.email._text_template") as mocked:
        text_template("some/template.txt", {"extra": "value"}, request)

    mocked.assert_called_once_with(
        "some/template.txt",
        {"site_name": settings.PROJECT_NAME, "site_url": settings.PARENT_HOST, "extra": "value"},
        request,
    )


def test_a_mail_sent_without_a_request_still_names_the_site():
    with patch("apps.common.email._mjml_template") as mocked:
        mjml_template("t.html", {}, None)

    assert mocked.call_args[0][1]["site_url"] == settings.PARENT_HOST


def test_context_overrides_the_global_defaults_on_collision():
    with patch("apps.common.email._text_template") as mocked:
        text_template("t.txt", {"site_name": "Custom name", "site_url": "custom.example.test"}, None)

    assert mocked.call_args[0][1] == {"site_name": "Custom name", "site_url": "custom.example.test"}


def test_a_mail_names_the_product_as_it_is_configured_now(settings):
    settings.PROJECT_NAME = "Renamed"

    with patch("apps.common.email._text_template") as mocked:
        text_template("t.txt", {}, None)

    assert mocked.call_args[0][1]["site_name"] == "Renamed"


def test_notice_mails_get_the_same_site_name_and_domain():
    assert notice_email_context(None, None) == {"site_name": settings.PROJECT_NAME, "site_url": settings.PARENT_HOST}


@pytest.mark.parametrize("backend, printed", [("console", True), ("smtp", False), ("locmem", False)])
def test_mail_is_only_printed_by_the_console_backend(settings, backend, printed):
    settings.EMAIL_BACKEND = f"django.core.mail.backends.{backend}.EmailBackend"

    assert mail_goes_to_the_console() is printed
