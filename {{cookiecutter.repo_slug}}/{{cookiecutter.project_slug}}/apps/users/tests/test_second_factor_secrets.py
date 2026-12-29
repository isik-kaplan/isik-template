import json

import pytest
from allauth.mfa.models import Authenticator
from allauth.mfa.recovery_codes.internal.auth import RecoveryCodes
from allauth.mfa.totp.internal.auth import TOTP
from cryptography.fernet import Fernet
from django.apps import apps
from django.core.checks import Tags, Warning, registry, run_checks
from django.core.exceptions import ImproperlyConfigured
from django.core.management import call_command
from django.db.models.signals import post_migrate

from apps.common.fields.encrypted import decipher
from apps.users.models.user import User
from apps.users.second_factor_secrets import encipher_stored, second_factors_have_a_key
{%- if cookiecutter.phone == "required" %}
from apps.users.tests.conftest import SIGNS_IN
{%- endif %}


pytestmark = pytest.mark.django_db

SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"


@pytest.fixture
def key(settings):
    settings.CREDENTIAL_KEY = Fernet.generate_key().decode()


@pytest.fixture
def ada(settings):
    """Somebody whose factors were set up before there was a key."""
    settings.CREDENTIAL_KEY = ""
    person = User.objects.create_user(username="ada", email="ada@example.test"{{ ", **SIGNS_IN" if cookiecutter.phone == "required" }})
    TOTP.activate(person, SECRET)
    RecoveryCodes.activate(person)
    return person


def _data(person, kind):
    return Authenticator.objects.get(user=person, type=kind).data


def _codes(person):
    return Authenticator.objects.get(user=person, type="recovery_codes").wrap().generate_codes()


def test_a_factor_set_up_with_a_key_is_stored_enciphered_and_still_reads(ada, key):
    Authenticator.objects.all().delete()
    TOTP.activate(ada, SECRET)
    RecoveryCodes.activate(ada)

    stored = json.dumps([_data(ada, "totp"), _data(ada, "recovery_codes")])
    assert SECRET not in stored
    assert stored.count('"fernet:') == 2
    assert decipher(_data(ada, "totp")["secret"]) == SECRET
    assert len(_codes(ada)) == 10


def test_without_a_key_a_factor_can_still_be_set_up_and_is_stored_as_it_stands(ada):
    assert _data(ada, "totp") == {"secret": SECRET}


def test_a_migrate_enciphers_what_was_stored_in_the_clear_and_every_code_still_works(ada, key):
    codes, seed = _codes(ada), _data(ada, "recovery_codes")["seed"]
    rest = {**_data(ada, "recovery_codes"), "used_mask": 5}
    Authenticator.objects.filter(type="recovery_codes").update(data=rest)

    call_command("migrate", verbosity=0)

    assert decipher(_data(ada, "totp")["secret"]) == SECRET != _data(ada, "totp")["secret"]
    enciphered = _data(ada, "recovery_codes")
    assert decipher(enciphered["seed"]) == seed != enciphered["seed"]
    # Which codes are used up stays.
    assert enciphered["used_mask"] == 5
    assert _codes(ada) == codes


def test_what_is_enciphered_already_is_left_alone(ada, key):
    encipher_stored()
    once = [_data(ada, "totp"), _data(ada, "recovery_codes")]

    encipher_stored()

    assert [_data(ada, "totp"), _data(ada, "recovery_codes")] == once


def test_a_factor_with_no_secret_is_passed_over(ada, key):
    Authenticator.objects.create(user=ada, type="webauthn", data={"name": "Key", "secret": "a name of its own"})
    Authenticator.objects.filter(type="totp").update(data={"name": "no secret"})

    encipher_stored()

    assert _data(ada, "totp") == {"name": "no secret"}
    assert _data(ada, "webauthn") == {"name": "Key", "secret": "a name of its own"}


def test_without_a_key_nothing_is_touched(ada, django_assert_num_queries):
    with django_assert_num_queries(0):
        encipher_stored()

    assert _data(ada, "totp") == {"secret": SECRET}


def test_an_enciphered_secret_does_not_read_once_the_key_is_gone(ada, key, settings):
    encipher_stored()
    settings.CREDENTIAL_KEY = ""

    with pytest.raises(ImproperlyConfigured):
        _codes(ada)


def test_it_runs_after_this_apps_migrations_alone_and_once():
    users = apps.get_app_config("users")

    assert encipher_stored in post_migrate._live_receivers(users)[0]
    assert encipher_stored not in post_migrate._live_receivers(apps.get_app_config("auth"))[0]
    assert post_migrate.disconnect(sender=users, dispatch_uid="users_encipher_second_factors")
    post_migrate.connect(encipher_stored, sender=users, dispatch_uid="users_encipher_second_factors")


def test_a_deploy_without_a_key_is_warned_about_while_two_factor_is_on(settings):
    settings.CREDENTIAL_KEY = ""
    settings.MFA_ENABLED = True
    warning = Warning(
        "CREDENTIAL_KEY is unset, so the secrets behind authenticator apps and recovery codes are stored in the clear.",
        hint="Set it to a Fernet key and keep it: what it enciphers can't be read without it.",
        id="users.W103",
    )

    assert second_factors_have_a_key(None) == [warning]
    assert warning in run_checks(tags=[Tags.security], include_deployment_checks=True)
    assert second_factors_have_a_key in registry.registry.deployment_checks


@pytest.mark.parametrize(("enabled", "credential_key"), [(False, ""), (True, "a key"), (False, "a key")])
def test_nothing_is_said_with_a_key_or_with_two_factor_off(settings, enabled, credential_key):
    settings.MFA_ENABLED = enabled
    settings.CREDENTIAL_KEY = credential_key

    assert second_factors_have_a_key(None) == []
