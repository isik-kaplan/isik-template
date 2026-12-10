from io import StringIO
{%- if cookiecutter.phone == "required" %}
from types import SimpleNamespace
{%- endif %}

import pytest
from allauth.account.models import EmailAddress
from django.core.management import call_command
{%- if cookiecutter.phone == "required" %}
from django.core.management.base import CommandError
{%- endif %}

{% if cookiecutter.phone == "required" -%}
from apps.users.management.commands import setup
{% endif -%}
from apps.users.models.user import User
from apps.users.names import NameRequirement

from {{ cookiecutter.project_slug }}.config import CONFIG as config


def _setup_output():
    out = StringIO()
    call_command("setup", stdout=out)
    return out.getvalue().splitlines()


@pytest.mark.django_db
def test_setup_creates_a_superuser_when_none_exists():
    assert not User.objects.filter(is_superuser=True).exists()
    call_command("setup")
    assert User.objects.filter(is_superuser=True).exists()


@pytest.mark.django_db
@pytest.mark.parametrize("requirement", NameRequirement)
def test_setup_gives_the_superuser_a_handle_only_where_one_is_asked_for(settings, requirement):
    settings.NAME_REQUIREMENT = requirement
    call_command("setup")

    handle = config.SETUP.SUPERUSER.USERNAME if "username" in requirement.offered else None
    assert User.objects.get(is_superuser=True).username == handle


@pytest.mark.django_db
def test_setup_creates_a_superuser_with_the_configured_credentials():
    call_command("setup")

    user = User.objects.get(is_superuser=True)
    assert user.email == config.SETUP.SUPERUSER.EMAIL
    assert user.check_password(config.SETUP.SUPERUSER.PASSWORD)
{%- if cookiecutter.phone == "required" %}
    assert (user.phone, user.phone_verified) == (config.SETUP.SUPERUSER.PHONE, True)
{%- endif %}
{%- if cookiecutter.phone == "required" %}


@pytest.mark.django_db
def test_setup_gives_the_superuser_no_number_while_numbers_are_switched_off(phone_off):
    call_command("setup")

    user = User.objects.get(is_superuser=True)
    assert (user.phone, user.phone_verified) == (None, False)


@pytest.mark.django_db
def test_setup_refuses_an_empty_number_while_every_account_needs_one(monkeypatch):
    superuser = SimpleNamespace(
        EMAIL="admin@example.test", PASSWORD=config.SETUP.SUPERUSER.PASSWORD, USERNAME="", PHONE=""
    )
    monkeypatch.setattr(setup, "config", SimpleNamespace(SETUP=SimpleNamespace(SUPERUSER=superuser)))

    with pytest.raises(CommandError) as refused:
        call_command("setup")
    assert str(refused.value) == "SETUP__SUPERUSER__PHONE is empty, and every account needs a number."
    assert not User.objects.filter(is_superuser=True).exists()
{%- endif %}


@pytest.mark.django_db
def test_setup_confirms_the_configured_address_so_the_superuser_can_sign_in_to_the_app():
    call_command("setup")

    address = EmailAddress.objects.get(user__is_superuser=True)
    assert address.email == config.SETUP.SUPERUSER.EMAIL
    assert address.verified
    assert address.primary


@pytest.mark.django_db
def test_setup_prints_a_success_message_naming_the_address():
    assert _setup_output()[-1] == f"Created superuser '{config.SETUP.SUPERUSER.EMAIL}'."


@pytest.mark.django_db
def test_setup_is_a_noop_when_a_superuser_already_exists():
    User.objects.create_superuser(username="existing", email="existing@example.test", password="x")
    call_command("setup")
    assert User.objects.filter(is_superuser=True).count() == 1


@pytest.mark.django_db
def test_setup_prints_a_skip_message_when_a_superuser_already_exists():
    User.objects.create_superuser(username="existing", email="existing@example.test", password="x")
    assert _setup_output()[-1] == "A superuser already exists, skipping."
