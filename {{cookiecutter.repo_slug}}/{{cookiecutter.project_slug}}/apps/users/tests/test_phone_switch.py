import pytest
from django.conf import settings

from apps.users.phone_switch import phone_settings


METHODS = frozenset({"email", "username"})


@pytest.mark.parametrize(
    ("requirement", "methods", "asked"),
    [
        ("required", {"email", "username", "phone"}, ["phone*"]),
        ("optional", {"email", "username"}, ["phone"]),
    ],
)
def test_switched_on_accounts_have_numbers_as_generated(requirement, methods, asked):
    built = phone_settings(requirement, enabled=True, login_methods=METHODS)

    assert (built["PHONE_ENABLED"], built["PHONE"]) == (True, requirement)
    assert built["ACCOUNT_LOGIN_METHODS"] == methods
    assert built["ACCOUNT_SIGNUP_FIELDS"] == ["email*", *asked, "username", "password1*"]


@pytest.mark.parametrize("requirement", ["required", "optional"])
def test_switched_off_accounts_are_as_without_numbers(requirement):
    built = phone_settings(requirement, enabled=False, login_methods=METHODS)

    assert (built["PHONE_ENABLED"], built["PHONE"]) == (False, "none")
    assert built["ACCOUNT_LOGIN_METHODS"] == METHODS
    assert built["ACCOUNT_SIGNUP_FIELDS"] == ["email*", "username", "password1*"]


def test_switched_off_nothing_can_text(phone_off):
    # With no sender, isik's SMS checks ask for no provider's credentials.
    assert "SMS" not in settings.ISIK["DJANGO"]
    assert settings.PHONE == "none"
