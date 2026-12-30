"""The auth config says the shortest password allowed, so the apps don't each hold a copy of the number."""

import pytest
from django.conf import settings as django_settings

from apps.users.headless_config import password_min_length


VALIDATION = "django.contrib.auth.password_validation"


def minimum(length):
    return {"NAME": f"{VALIDATION}.MinimumLengthValidator", "OPTIONS": {"min_length": length}}


@pytest.mark.django_db
@pytest.mark.parametrize("client_name", ["app", "browser"])
def test_both_clients_hear_the_shortest_password_beside_all_allauth_says(client, settings, client_name):
    settings.AUTH_PASSWORD_VALIDATORS = [minimum(9)]

    response = client.get(f"/v0/{client_name}/config", HTTP_HOST=f"auth.{django_settings.PARENT_HOST}")

    assert response.status_code == 200
    assert response.headers["Content-Type"] == "application/json"
    account = response.json()["data"]["account"]
    assert account["password_min_length"] == 9
    assert account["is_open_for_signup"] is True


@pytest.mark.django_db
def test_no_length_asked_for_is_said_as_null(client, settings):
    settings.AUTH_PASSWORD_VALIDATORS = [{"NAME": f"{VALIDATION}.NumericPasswordValidator"}]

    response = client.get("/v0/app/config", HTTP_HOST=f"auth.{django_settings.PARENT_HOST}")

    assert response.json()["data"]["account"]["password_min_length"] is None


def test_the_length_is_the_one_the_validators_ask_for_the_longest_when_several_do(settings):
    settings.AUTH_PASSWORD_VALIDATORS = [
        minimum(6),
        {"NAME": f"{VALIDATION}.CommonPasswordValidator"},
        minimum(15),
        minimum(8),
    ]

    assert password_min_length() == 15


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("minimum_age", "store", "said"),
    [
        (0, False, (0, False, [])),
        # The store only ever speaks of an age: with none set it isn't asked.
        (0, True, (0, False, [])),
        (13, False, (13, False, [])),
        (13, True, (13, True, ["US"])),
    ],
)
def test_the_apps_hear_the_youngest_age_and_whether_to_ask_the_store(client, settings, minimum_age, store, said):
    settings.MINIMUM_AGE, settings.STORE_AGE_CHECK, settings.STORE_AGE_REGIONS = minimum_age, store, ["US"]

    response = client.get("/v0/app/config", HTTP_HOST=f"auth.{django_settings.PARENT_HOST}")

    account = response.json()["data"]["account"]
    assert (account["minimum_age"], account["store_age_check"], account["store_age_regions"]) == said
{%- if cookiecutter.phone != "excluded" %}


@pytest.mark.django_db
@pytest.mark.parametrize("to_log", [True, False])
def test_whoever_waits_for_a_text_can_be_told_it_went_to_the_log(client, settings, to_log):
    settings.SMS_TO_LOG = to_log

    response = client.get("/v0/browser/config", HTTP_HOST=f"auth.{django_settings.PARENT_HOST}")

    assert response.json()["data"]["account"]["texts_go_to_log"] is to_log
{%- endif %}
