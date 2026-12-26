import os
import subprocess
import sys
from types import SimpleNamespace

import pytest
from allauth.utils import build_absolute_uri
from django.conf import settings
from django.test import RequestFactory, override_settings
from isik.django.apps.common.checks import Check, CheckOption, Severity

from apps.common.storages import configured_storage

from {{ cookiecutter.project_slug }} import settings as project_settings
from {{ cookiecutter.project_slug }}.config import CONFIG as config
from {{ cookiecutter.project_slug }}.settings import _origins, _published_port
{%- if cookiecutter.social_login == "excluded" %}


def test_without_social_login_no_provider_is_installed_and_passwords_are_the_way_in():
    assert not [app for app in settings.INSTALLED_APPS if app.startswith("allauth.socialaccount")]
    assert settings.ACCOUNT_REAUTHENTICATION_METHODS == ["password", "mfa"]
{%- else %}


def test_social_login_starts_as_the_project_was_made_with():
    assert config.SOCIAL_LOGIN.ENABLED is {{ "True" if cookiecutter.social_login == "on" else "False" }}


def test_switched_off_social_login_installs_and_offers_no_provider_whatever_is_listed():
    """A fresh interpreter, since settings are built once, at import."""
    script = (
        "from {{ cookiecutter.project_slug }} import settings; "
        "print([app for app in settings.INSTALLED_APPS if '.providers.' in app]); "
        "print(settings.SOCIALACCOUNT_PROVIDERS, settings.SOCIAL_LOGIN_ENABLED)"
    )
    env = {
        **os.environ,
        "{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ENABLED": "false",
        # Settings refuse sign-in through providers alone with them switched off.
        "{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY": "false",
        "{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS": "github,google",
    }

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-2:] == ["[]", "{} False"]


def test_social_login_installs_and_configures_exactly_the_named_providers():
    """A fresh interpreter, since settings are built once, at import."""
    script = (
        "from {{ cookiecutter.project_slug }} import settings; "
        "print([app for app in settings.INSTALLED_APPS if '.providers.' in app]); "
        "print(sorted(settings.SOCIALACCOUNT_PROVIDERS))"
    )
    providers = "github,openid_connect:corp,google,openid_connect:customers"
    env = {
        **os.environ,
        "{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ENABLED": "true",
        "{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS": providers,
    }

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    # Two issuers, one provider: installed once.
    assert result.stdout.splitlines()[-2:] == [
        "['allauth.socialaccount.providers.github', 'allauth.socialaccount.providers.openid_connect', "
        "'allauth.socialaccount.providers.google']",
        "['github', 'google', 'openid_connect']",
    ]
{%- endif %}


def test_the_name_is_set_once_and_everything_server_side_reads_it():
    """A fresh interpreter, since settings are built once, at import."""
    script = (
        "from {{ cookiecutter.project_slug }} import settings; "
        "print(settings.PROJECT_NAME); print(settings.MFA_TOTP_ISSUER); print(settings.SPECTACULAR_SETTINGS['TITLE'])"
    )
    env = {**os.environ, "{{ cookiecutter.config_prefix }}__NAME": "Renamed"}

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-3:] == ["Renamed", "Renamed", "Renamed API"]


def test_the_name_defaults_to_the_one_the_project_was_made_with():
    assert config.NAME == {{ cookiecutter.project_name|tojson }}


@pytest.mark.parametrize(("given", "processes"), [(None, 2), ("5", 5)])
def test_the_worker_runs_two_tasks_at_once_unless_told_otherwise(given, processes):
    """A fresh interpreter, since the worker reads its settings once, at start."""
    name = "{{ cookiecutter.config_prefix }}__WORKER__CONCURRENCY"
    env = {key: value for key, value in os.environ.items() if key != name} | ({name: given} if given else {})
    script = "from {{ cookiecutter.project_slug }}.celery import app; print(app.conf.worker_concurrency)"

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-1] == str(processes)


def _variables(settings, *path):
    for name, value in settings.items():
        if isinstance(value, dict):
            yield from _variables(value, *path, name)
        else:
            yield "__".join(["{{ cookiecutter.config_prefix }}", *path, name])


def test_what_nobody_set_may_come_as_blank():
    """As a hosting panel passes it: the project starts, and as it does with nothing there."""
    script = (
        "import django; django.setup(); from django.conf import settings; "
        "print([settings.ACCOUNT_SELF_DELETION, settings.MFA_REQUIRED, settings.MINIMUM_AGE, settings.DELETE_INACTIVE, "
        "settings.INACTIVE_AFTER_DAYS, settings.DATA_EXPORT, settings.NAME_REQUIREMENT, settings.ACCOUNT_DELETION])"
    )
    blank = {name: "" for name in _variables(config) if name not in os.environ}

    said = [
        subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True).stdout
        for env in (os.environ, {**os.environ, **blank})
    ]

    assert len(blank) > 40
    assert said[0].splitlines()[-1] == said[1].splitlines()[-1]
{%- if cookiecutter.webhooks != "excluded" %}


def test_webhooks_start_as_the_project_was_made_with():
    """A fresh interpreter without the switch, which the test run turns on (scripts/webhooks_on.py)."""
    script = "from {{ cookiecutter.project_slug }}.config import CONFIG; print(CONFIG.WEBHOOKS.ENABLED)"
    env = {name: value for name, value in os.environ.items() if name != "{{ cookiecutter.config_prefix }}__WEBHOOKS__ENABLED"}

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-1] == "{{ "True" if cookiecutter.webhooks_enabled == "on" else "False" }}"


@pytest.mark.parametrize(("enabled", "sent"), [("true", True), ("false", False)])
def test_switching_webhooks_adds_or_leaves_out_the_channel_they_are_sent_on(enabled, sent):
    """A fresh interpreter, since settings and the kinds' channels are built once, at start: a kind sent to an
    endpoint names the webhook only while they're on, so a migrate mirrors it, and an endpoint is sent nothing."""
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
    script = (
        "import django; django.setup(); "
        "from django.conf import settings; from isik.django.apps.notifications.kinds import kinds; "
        "print(settings.WEBHOOKS_ENABLED); print('webhook' in settings.ISIK['DJANGO']['NOTIFICATIONS']['CHANNELS']); "
        "print('webhook' in kinds()['{{ 'token_created' if cookiecutter.personal_access_tokens != 'excluded' else 'application_reviewed' }}'].policies)"
    )
    lines = 3
{%- else %}
    # No kind here is one an endpoint may be sent, so only the channel is left to check.
    script = (
        "import django; django.setup(); from django.conf import settings; "
        "print(settings.WEBHOOKS_ENABLED); print('webhook' in settings.ISIK['DJANGO']['NOTIFICATIONS']['CHANNELS'])"
    )
    lines = 2
{%- endif %}
    env = {**os.environ, "{{ cookiecutter.config_prefix }}__WEBHOOKS__ENABLED": enabled}

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-lines:] == [str(sent)] * lines
{%- else %}


def test_without_webhooks_nothing_is_sent_to_one():
    assert project_settings.WEBHOOKS_ENABLED is False
    assert "webhook" not in project_settings.ISIK["DJANGO"]["NOTIFICATIONS"]["CHANNELS"]
{%- endif %}

{%- if cookiecutter.phone != "excluded" %}


def test_phone_numbers_start_as_the_project_was_made_with():
    assert config.ACCOUNTS.PHONE.ENABLED is {{ "True" if cookiecutter.phone_enabled == "on" else "False" }}


@pytest.mark.parametrize(("enabled", "phone", "texts"), [("true", {{ cookiecutter.phone|tojson }}, True), ("false", "none", False)])
def test_switching_phone_numbers_decides_what_accounts_ask_and_whether_anything_texts(enabled, phone, texts):
    """A fresh interpreter, since settings are read once, at start."""
    script = (
        "import django; django.setup(); from django.conf import settings; "
        "print(settings.PHONE); print('SMS' in settings.ISIK['DJANGO']); "
        "print(any(field.startswith('phone') for field in settings.ACCOUNT_SIGNUP_FIELDS))"
    )
    env = {**os.environ, "{{ cookiecutter.config_prefix }}__ACCOUNTS__PHONE__ENABLED": enabled}

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-3:] == [phone, str(texts), str(texts)]
{%- else %}


def test_without_phone_numbers_nothing_asks_for_or_texts_one():
    assert project_settings.PHONE == "none"
    assert "SMS" not in project_settings.ISIK["DJANGO"]
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}


def test_the_signing_key_may_spell_its_line_breaks_as_backslash_n():
    """A fresh interpreter, since settings are built once, at import."""
    script = "from {{ cookiecutter.project_slug }} import settings; print(repr(settings.OAUTH2_PROVIDER['OIDC_RSA_PRIVATE_KEY']))"
    env = {
        **os.environ,
        "{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__MODE": "auto",
        "{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__SIGNING_KEY": "-----BEGIN-----\\nkey\\n-----END-----",
    }

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-1] == repr("-----BEGIN-----\nkey\n-----END-----")
{%- endif %}


@pytest.fixture
def standard_ports(monkeypatch):
    """80 and 443, whatever this machine's .env publishes on."""
    monkeypatch.setattr(project_settings, "config", SimpleNamespace(HTTP_PORT="80", HTTPS_PORT="443"))


@pytest.mark.usefixtures("standard_ports")
def test_origins_under_debug_accept_both_schemes_so_local_https_works_beside_http():
    assert _origins(["a.test", "api.a.test"], True) == [
        "http://a.test",
        "https://a.test",
        "http://api.a.test",
        "https://api.a.test",
    ]


@pytest.mark.usefixtures("standard_ports")
def test_origins_outside_debug_are_https_only():
    assert _origins(["a.test", "api.a.test"], False) == ["https://a.test", "https://api.a.test"]


@pytest.mark.parametrize(
    ("http", "https", "expected"),
    [
        ("80", "443", {"http": "", "https": ""}),
        ("8090", "443", {"http": ":8090", "https": ""}),
        ("80", "8453", {"http": "", "https": ":8453"}),
        # A scheme's own port on the other scheme is still a port to keep.
        ("443", "80", {"http": ":443", "https": ":80"}),
    ],
)
def test_a_published_port_other_than_the_schemes_own_is_kept(monkeypatch, http, https, expected):
    monkeypatch.setattr(project_settings, "config", SimpleNamespace(HTTP_PORT=http, HTTPS_PORT=https))

    assert {scheme: _published_port(scheme) for scheme in ("http", "https")} == expected


def test_origins_allow_the_published_port_beside_the_portless_one(monkeypatch):
    monkeypatch.setattr(project_settings, "config", SimpleNamespace(HTTP_PORT="8090", HTTPS_PORT="443"))

    assert _origins(["a.test"], True) == ["http://a.test", "http://a.test:8090", "https://a.test"]


# config.DEBUG, not settings.DEBUG: pytest-django forces the latter off after these lists were built.
def test_csrf_trusts_the_frontend_and_every_backend_subdomain():
    hosts = [config.DOMAIN, f"api.{config.DOMAIN}", f"admin.{config.DOMAIN}", f"auth.{config.DOMAIN}"]
    assert settings.CSRF_TRUSTED_ORIGINS == _origins(hosts, config.DEBUG)


@pytest.mark.django_db
def test_the_frontend_may_send_an_idempotency_key_across_origins(client):
    response = client.options(
        "/v0/users/me/",
        HTTP_HOST=f"api.{config.DOMAIN}",
        HTTP_ORIGIN=_origins([config.DOMAIN], config.DEBUG)[0],
        HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
        HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type,idempotency-key,x-csrftoken",
    )

    assert "idempotency-key" in response["Access-Control-Allow-Headers"].split(", ")
    assert "x-csrftoken" in response["Access-Control-Allow-Headers"].split(", ")


{% if cookiecutter.offline != "excluded" -%}
@pytest.mark.parametrize("host", [config.DOMAIN, f"admin.{config.DOMAIN}"])
@pytest.mark.django_db
def test_a_device_may_send_what_its_sync_sends_across_origins(client, host):
    sends = {"content-type", "idempotency-key", "if-match", "if-none-match", "sync-protocol", "x-csrftoken"}
    response = client.options(
        "/v0/sync/capabilities",
        HTTP_HOST=f"api.{config.DOMAIN}",
        HTTP_ORIGIN=_origins([host], config.DEBUG)[0],
        HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
        HTTP_ACCESS_CONTROL_REQUEST_HEADERS=",".join(sorted(sends)),
    )

    assert sends <= set(response["Access-Control-Allow-Headers"].split(", "))
    assert {"ETag", "Retry-After"} <= set(settings.CORS_EXPOSE_HEADERS)


{% endif -%}
def test_cors_allows_only_the_frontends_origins():
    assert settings.CORS_ALLOWED_ORIGINS == _origins([config.DOMAIN, f"admin.{config.DOMAIN}"], config.DEBUG)


@pytest.mark.parametrize(
    ("debug", "expected"),
    [("false", ["31536000", "True", "False"]), ("true", ["0", "False", "False"])],
)
def test_outside_debug_browsers_stay_on_https_for_a_year_across_subdomains(debug, expected):
    """Each DEBUG in an interpreter of its own, since settings are built once, at import."""
    script = (
        "from {{ cookiecutter.project_slug }} import settings; "
        "print(settings.SECURE_HSTS_SECONDS, settings.SECURE_HSTS_INCLUDE_SUBDOMAINS, "
        "getattr(settings, 'SECURE_HSTS_PRELOAD', False))"
    )
{%- if cookiecutter.social_login_only %}
    # Outside DEBUG, SOCIAL_LOGIN__ONLY refuses to start with no provider.
    env = {
        **os.environ,
        "{{ cookiecutter.config_prefix }}__DEBUG": debug,
        "{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS": "github",
    }
{%- else %}
    env = {**os.environ, "{{ cookiecutter.config_prefix }}__DEBUG": debug}
{%- endif %}

    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)

    assert result.stdout.splitlines()[-1].split() == expected


def test_allauth_forces_https_links_exactly_when_the_frontend_is_https():
    assert settings.ACCOUNT_DEFAULT_HTTP_PROTOCOL == ("http" if config.DEBUG else "https")


def test_absolute_uris_follow_the_forwarded_https_scheme():
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{config.DOMAIN}", HTTP_X_FORWARDED_PROTO="https")

    assert build_absolute_uri(request, "/callback/") == f"https://auth.{config.DOMAIN}/callback/"


@override_settings(ACCOUNT_DEFAULT_HTTP_PROTOCOL="https")
def test_absolute_uris_are_https_outside_debug_even_without_the_forwarded_scheme():
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{config.DOMAIN}")

    assert build_absolute_uri(request, "/callback/") == f"https://auth.{config.DOMAIN}/callback/"


def test_the_served_api_document_is_in_the_language_the_clients_were_generated_in():
    assert settings.ISIK["DJANGO"]["SCHEMA_LANGUAGE"] == settings.LANGUAGE_CODE


def test_a_view_outside_the_transaction_fails_startup_rather_than_warning():
    """Idempotency keys and version checks count on ATOMIC_REQUESTS."""
    assert settings.ISIK["DJANGO"]["CHECKS"][Check.NOT_ATOMIC] == {CheckOption.SEVERITY: Severity.ERROR}


def test_uploads_go_where_the_storage_settings_say():
    """The module's own: the suite runs on a storage of its own, swapped in over it."""
    assert project_settings.STORAGES["default"] == configured_storage(
        config.STORAGE.BACKEND,
        bucket_name=config.STORAGE.BUCKET_NAME,
        endpoint_url=config.STORAGE.ENDPOINT_URL,
        access_key_id=config.STORAGE.ACCESS_KEY_ID,
        secret_access_key=config.STORAGE.SECRET_ACCESS_KEY,
        region_name=config.STORAGE.REGION_NAME,
        addressing_style=config.STORAGE.ADDRESSING_STYLE,
    )


def test_the_providers_addressing_style_reaches_the_storage_backend():
    """Fresh interpreters: settings are built once, at import. Path unless told: the bundled Garage takes no other."""
    name = "{{ cookiecutter.config_prefix }}__STORAGE__ADDRESSING_STYLE"
    style = "settings.STORAGES['default']['OPTIONS']['addressing_style']"
    script = f"from {{ cookiecutter.project_slug }} import settings; print({style})"
    in_a_bucket = {**os.environ, "{{ cookiecutter.config_prefix }}__STORAGE__BACKEND": "s3"}
    unset = {key: value for key, value in in_a_bucket.items() if key != name}
    runs = [
        subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, check=True)
        for env in (unset, {**unset, name: "virtual"})
    ]
    styles = [run.stdout.split()[-1] for run in runs]

    assert styles == ["path", "virtual"]
