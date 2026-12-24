"""The auth config names the length the password validators ask for: one shorter is refused, that long is not."""

import pytest
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.test import Client, override_settings
from hypothesis import example, given
from hypothesis import strategies as st


MINIMUM = "django.contrib.auth.password_validation.MinimumLengthValidator"


@pytest.mark.django_db
@given(st.lists(st.integers(1, 40), max_size=3), st.sampled_from(["app", "browser"]))
@example([], "app")
@example([12], "browser")
@example([5, 9], "app")
def test_the_length_said_is_the_length_enforced(lengths, client_name):
    validators = [{"NAME": MINIMUM, "OPTIONS": {"min_length": length}} for length in lengths]
    with override_settings(AUTH_PASSWORD_VALIDATORS=validators):
        response = Client().get(f"/v0/{client_name}/config", HTTP_HOST=f"auth.{settings.PARENT_HOST}")
        said = response.json()["data"]["account"]["password_min_length"]
        if not lengths:
            assert said is None
            return
        validate_password("a" * said)
        with pytest.raises(ValidationError):
            validate_password("a" * (said - 1))
