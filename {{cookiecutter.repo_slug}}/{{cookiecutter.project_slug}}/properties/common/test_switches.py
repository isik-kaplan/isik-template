{%- set features_switch = cookiecutter.personal_access_tokens != "excluded" or cookiecutter.webhooks != "excluded" %}
{%- set signs_in = features_switch or cookiecutter.phone != "excluded" or cookiecutter.social_login != "excluded" -%}
"""Every on/off switch a deployment sets in its environment, drawn on and off: off, its routes are not found and
nothing it does happens; on, they answer."""

import io
{%- if cookiecutter.phone != "excluded" %}
from types import SimpleNamespace
{%- endif %}

import pytest
{%- if cookiecutter.social_login != "excluded" %}
from django.core.exceptions import ImproperlyConfigured
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
from django.core.management import call_command
from django.core.management.base import CommandError
{%- endif %}
from django.db import transaction
from django.test import override_settings
from hypothesis import {% if cookiecutter.phone != "excluded" %}example, {% endif %}given
from hypothesis import strategies as st

from apps.common.images import image_type
from apps.common.links import api_path
{%- if cookiecutter.phone != "excluded" %}
from apps.users.management.commands import setup
{%- endif %}
from apps.users.models.user import User
{%- if cookiecutter.phone != "excluded" %}
from apps.users.phone_check import nobody_is_locked_out_by_requiring_a_number
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.social_login import social_login_only
{%- endif %}
{%- if signs_in %}
from apps.users.tests.conftest import PASSWORD{% if cookiecutter.phone != "excluded" or cookiecutter.social_login != "excluded" %}, Headless{% endif %}
{%- endif %}
{%- if cookiecutter.phone != "excluded" and cookiecutter.webhooks != "excluded" %}
from conftest import _phone, _webhooks
{%- elif cookiecutter.phone != "excluded" %}
from conftest import _phone
{%- elif cookiecutter.webhooks != "excluded" %}
from conftest import _webhooks
{%- endif %}

{%- if signs_in %}


def _staff(client, **fields):
    user = User.objects.create_user(
        username="staffer", email="staffer@example.test", password=PASSWORD, is_staff=True, is_superuser=True, **fields
    )
    client.force_login(user)
    return user
{%- endif %}
{%- if features_switch %}


@pytest.mark.django_db
@given(on=st.booleans())
def test_the_feature_grants_and_settings_show_only_what_is_switched_on(client, on):
    with transaction.atomic(), override_settings(PERSONAL_ACCESS_TOKENS_ENABLED=on{% if cookiecutter.webhooks != "excluded" %}, **_webhooks(on){% endif %}):
        _staff(client)
{%- if cookiecutter.webhooks == "users" %}
        features = {row["name"] for row in client.get(api_path("features:features-list")).json()}
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        kinds = {row["kind"] for row in client.get(api_path("notifications:kinds-list")).json()}
        shown = {row["name"] for row in client.get(api_path("features:settings-list")).json()}
{%- endif %}

{%- if cookiecutter.personal_access_tokens != "excluded" %}
        assert ("token_created" in kinds) is on
        assert ("token_lifetime_days" in shown) is on
        assert (client.get(api_path("users:personal-access-tokens-list")).status_code == 404) is not on
{%- endif %}
{%- if cookiecutter.webhooks == "users" %}
        assert ("webhooks" in features) is on
{%- endif %}
{%- if cookiecutter.webhooks != "excluded" %}
        assert (client.get(api_path("notifications:endpoints-list")).status_code == 404) is not on
{%- endif %}
        client.logout()
        transaction.set_rollback(True)
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.mark.django_db
@given(on=st.booleans())
def test_a_token_is_a_credential_only_while_tokens_are_on(client, on):
    with transaction.atomic(), override_settings(PERSONAL_ACCESS_TOKENS_ENABLED=True):
        _staff(client)
        made = client.post(
            api_path("users:personal-access-tokens-list"),
            {"name": "script", "scopes": ["users.view_user"]},
            content_type="application/json",
        )
        client.logout()
        token = made.json().get("token") if made.status_code == 201 else "pat_not-a-real-one"
        with override_settings(PERSONAL_ACCESS_TOKENS_ENABLED=on):
            answer = client.get(api_path("users:users-me"), headers={"Authorization": f"Bearer {token}"})
        assert answer.status_code in (200, 401, 403)
        if not on:
            assert answer.status_code != 200
        transaction.set_rollback(True)
{%- endif %}

{%- if cookiecutter.legal_documents != "excluded" %}


@pytest.mark.django_db
@given(on=st.booleans(), number=st.integers(min_value=1, max_value=3))
def test_the_legal_documents_answer_and_are_accepted_only_while_on(client, on, number):
    from apps.documents.acceptances import accept_documents_in_force
    from apps.documents.tests.conftest import published

    with transaction.atomic(), override_settings(LEGAL_DOCUMENTS_ENABLED=on):
        published(text="Kept.")
        person = User.objects.create_user(username="reader", email="reader@example.test")
        accept_documents_in_force(person)

        current = client.get(api_path("documents:documents-detail", "terms-of-service"))
        version = client.get(api_path("documents:documents-version", "terms-of-service", number))

        assert (current.status_code == 404) is not on
        assert version.status_code == (200 if on and number == 1 else 404)
        assert person.acceptances.count() == int(on)
        transaction.set_rollback(True)
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}


@pytest.mark.django_db
@given(on=st.booleans())
def test_the_phone_routes_answer_only_while_numbers_are_on(client, on):
    with transaction.atomic(), override_settings(**_phone(on)):
        _staff(client)
        answer = Headless(client).call("GET", "account:manage_phone")
        assert (answer.status_code == 404) is not on
        client.logout()
        transaction.set_rollback(True)


@pytest.mark.django_db
@example(required=True, numbered=[False], migrated=True)
@given(required=st.booleans(), numbered=st.lists(st.booleans(), max_size=3), migrated=st.booleans())
def test_requiring_numbers_is_refused_while_an_active_account_has_none(settings, required, numbered, migrated):
    with transaction.atomic(), pytest.MonkeyPatch.context() as patch:
        settings.PHONE = "required" if required else "optional"
        # Before migrate has made the accounts' table, there is nobody to lock out.
        if not migrated:
            patch.setattr("apps.users.phone_check.connection.introspection.table_names", lambda: [])
        for index, has in enumerate(numbered):
            User.objects.create_user(
                username=f"person{index}",
                email=f"person{index}@example.test",
                phone=f"+1415555{index:04d}" if has else None,
            )
        refused = nobody_is_locked_out_by_requiring_a_number(None, databases=["default"])
        assert bool(refused) == (required and migrated and not all(numbered))
        transaction.set_rollback(True)


@pytest.mark.django_db
@given(empty=st.booleans())
def test_setup_asks_a_number_of_the_superuser_while_every_account_needs_one(settings, empty):
    superuser = SimpleNamespace(
        EMAIL="admin@example.test", PASSWORD=PASSWORD, USERNAME="", PHONE="" if empty else "+14155550199"
    )
    with transaction.atomic(), pytest.MonkeyPatch.context() as patch:
        settings.PHONE = "required"
        patch.setattr(setup, "config", SimpleNamespace(SETUP=SimpleNamespace(SUPERUSER=superuser)))
        try:
            call_command("setup", stdout=io.StringIO())
            made = True
        except CommandError:
            made = False
        assert made is not empty
        transaction.set_rollback(True)
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.django_db
@given(on=st.booleans(), only=st.booleans())
def test_signing_in_only_through_providers_needs_social_login_on(client, on, only):
    try:
        social_login_only(only, ["github"], False, enabled=on)
        started = True
    except ImproperlyConfigured:
        started = False
    assert started is (on or not only)
    with transaction.atomic(), override_settings(SOCIAL_LOGIN_ENABLED=on):
        _staff(client)
        assert (Headless(client).call("GET", "socialaccount:manage_providers").status_code == 404) is not on
        client.logout()
        transaction.set_rollback(True)
{%- endif %}


@given(data=st.binary(max_size=64))
def test_only_bytes_an_image_library_reads_are_an_image(data):
    assert image_type(io.BytesIO(data)) is None
