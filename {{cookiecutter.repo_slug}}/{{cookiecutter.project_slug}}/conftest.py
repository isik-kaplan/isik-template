import contextlib
import copy
import fcntl
import itertools
import logging
import os
import tempfile
import uuid
from pathlib import Path

import pytest
from allauth.account.internal.flows.login import (
    _AUTHENTICATION_METHODS_USER_SESSION_KEY,
    AUTHENTICATION_METHODS_SESSION_KEY,
)
from allauth.account.internal.userkit import user_id_to_str
from django.conf import settings as django_settings
from django.core.cache import cache
from django.db import connections, transaction
from django.test import Client
from isik.django import scheduling
from isik.django.apps.common.db.concurrency import current_concurrency_etag
from isik.django.apps.common.db.constraints import lifted_constraint
from isik.django.apps.idempotency.drf import IdempotencyMixin
from isik.django.apps.notifications import pipeline
from isik.django.apps.notifications.choices import DeliveryState
from isik.django.apps.notifications.swapping import get_delivery_model

from apps.common.logging.emit import AUDIT_LOGGER, LOGGER
from apps.common.logging.events import PAYLOAD
from apps.scheduling import declarations
from apps.users.models.user import User
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.social_login import reauthentication_methods
{%- endif %}

from {{ cookiecutter.project_slug }}.celery import app as celery_app
from {{ cookiecutter.project_slug }}.config import CONFIG as config


CONFIGURED_CACHES = django_settings.CACHES


@pytest.fixture
def configured_cache(request, settings):
    """The configured cache, ready as the backend finds it: a database cache's table is made first, as
    entrypoint.sh's createcachetable makes it."""
    if CONFIGURED_CACHES["default"]["BACKEND"] == "django.core.cache.backends.db.DatabaseCache":
        from django.core.management import call_command

        request.getfixturevalue("db")
        settings.CACHES = CONFIGURED_CACHES
        call_command("createcachetable")


@pytest.fixture(autouse=True, scope="session")
def _a_cache_of_its_own():
    """Per-process: each worker clears it between tests, which would wipe another's counts if shared."""
    from django.test import override_settings

    with override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}):
        yield
{%- if cookiecutter.legal_documents != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _both_legal_documents_declared():
    """Both documents a bake can choose, whichever it declared: a test of fewer or none declares its own."""
    from apps.documents import declarations
    from apps.documents.declarations import LegalDocument

    class Both:
        TERMS_OF_SERVICE = LegalDocument("terms-of-service", "Terms of Service")
        PRIVACY_POLICY = LegalDocument("privacy-policy", "Privacy Policy")

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(declarations, "LegalDocuments", Both)
        yield
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _passwords_sign_in():
    """Whatever SOCIAL_LOGIN__ONLY the environment holds: a test without passwords asks for `social_login_only`."""
    from django.test import override_settings

    with override_settings(SOCIAL_LOGIN_ONLY=False, ACCOUNT_REAUTHENTICATION_METHODS=reauthentication_methods(False)):
        yield


@pytest.fixture
def social_login_only(settings):
    settings.SOCIAL_LOGIN_ONLY = True
    settings.ACCOUNT_REAUTHENTICATION_METHODS = reauthentication_methods(True)


@pytest.fixture(autouse=True, scope="session")
def _social_login_on():
    """Whatever SOCIAL_LOGIN__ENABLED the environment holds: a test of it switched off asks for `social_login_off`."""
    from django.test import override_settings

    with override_settings(SOCIAL_LOGIN_ENABLED=True):
        yield


@pytest.fixture
def social_login_off(settings):
    settings.SOCIAL_LOGIN_ENABLED = False
{%- endif %}


def inbound_set(**changed):
    """Settings with isik's INBOUND ones changed, for `override_settings`."""
    isik = copy.deepcopy(django_settings.ISIK)
    isik["DJANGO"]["INBOUND"].update(changed)
    return {"ISIK": isik}
{%- if cookiecutter.webhooks != "excluded" %}


def _webhooks(enabled):
    """Settings as a deployment with WEBHOOKS__ENABLED so builds them: the switch, and the channel it adds or leaves."""
    from isik.django.apps.notifications.channels import Channel

    isik = copy.deepcopy(django_settings.ISIK)
    channels = [channel for channel in isik["DJANGO"]["NOTIFICATIONS"]["CHANNELS"] if channel != Channel.WEBHOOK]
    if enabled:
        channels.insert(2, Channel.WEBHOOK)
    isik["DJANGO"]["NOTIFICATIONS"]["CHANNELS"] = tuple(channels)
    return {"WEBHOOKS_ENABLED": enabled, "ISIK": isik}


@pytest.fixture(autouse=True, scope="session")
def _webhooks_on():
    """Whatever WEBHOOKS__ENABLED the environment holds: a test of them switched off asks for `webhooks_off`."""
    from django.test import override_settings

    with override_settings(**_webhooks(True)):
        yield


@pytest.fixture
def webhooks_off(settings):
    for name, value in _webhooks(False).items():
        setattr(settings, name, value)
{%- endif %}

{%- if cookiecutter.phone != "excluded" %}


def _phone(enabled):
    """Settings as a deployment with ACCOUNTS__PHONE__ENABLED so builds them: what accounts ask, and an SMS sender."""
    from apps.users.phone_switch import phone_settings

    isik = copy.deepcopy(django_settings.ISIK)
    if enabled:
        # isik's plugin has made a configured sender its outbox already; a deployment started off has none to make.
        isik["DJANGO"].setdefault("SMS", {"default": {"BACKEND": "isik.django.sms.backends.locmem.SMSBackend"}})
    else:
        isik["DJANGO"].pop("SMS", None)
    requirement = {{ cookiecutter.phone|tojson }}
    built = phone_settings(requirement, enabled=enabled, login_methods=django_settings.NAME_REQUIREMENT.login_methods)
    return {**built, "ISIK": isik}


@pytest.fixture(autouse=True, scope="session")
def _phone_on():
    """Whatever ACCOUNTS__PHONE__ENABLED the environment holds: a test of numbers switched off asks for `phone_off`."""
    from django.test import override_settings

    with override_settings(**_phone(True)):
        yield


@pytest.fixture
def phone_off(settings):
    for name, value in _phone(False).items():
        setattr(settings, name, value)
{%- endif %}

{%- if cookiecutter.legal_documents != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _legal_documents_on():
    """Whatever LEGAL_DOCUMENTS__ENABLED the environment holds, and on even with none chosen: the documents app is
    there either way. A test of them off asks for `legal_documents_off`."""
    from django.test import override_settings

    with override_settings(LEGAL_DOCUMENTS_ENABLED=True):
        yield


@pytest.fixture
def legal_documents_off(settings):
    settings.LEGAL_DOCUMENTS_ENABLED = False
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _attachments_on():
    """Whatever ATTACHMENTS__ENABLED the environment holds: a test of them off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(ATTACHMENTS_ENABLED=True):
        yield


@pytest.fixture
def attachments_off(settings):
    settings.ATTACHMENTS_ENABLED = False
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _impersonation_on():
    """Whatever IMPERSONATION__ENABLED the environment holds: a test of it off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(IMPERSONATION_ENABLED=True):
        yield


@pytest.fixture
def impersonation_off(settings):
    settings.IMPERSONATION_ENABLED = False
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _invitations_on():
    """Whatever INVITATIONS__ENABLED the environment holds: a test of it off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(INVITATIONS_ENABLED=True):
        yield


@pytest.fixture
def invitations_off(settings):
    settings.INVITATIONS_ENABLED = False
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _billing_on():
    """Whatever BILLING__ENABLED the environment holds: a test of it off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(BILLING_ENABLED=True):
        yield


@pytest.fixture
def billing_off(settings):
    settings.BILLING_ENABLED = False
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _personal_access_tokens_on():
    """Whatever PERSONAL_ACCESS_TOKENS__ENABLED the environment holds: a test of them off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(PERSONAL_ACCESS_TOKENS_ENABLED=True):
        yield


@pytest.fixture
def personal_access_tokens_off(settings):
    settings.PERSONAL_ACCESS_TOKENS_ENABLED = False
{%- endif %}


@pytest.fixture(autouse=True, scope="session")
def _second_factor_required_of_nobody():
    """Whatever MFA__* the environment holds: a test of the requirement sets it itself, so a project generated
    with `everyone` doesn't send every other test to the setup page."""
    from django.test import override_settings

    with override_settings(MFA_ENABLED=True, MFA_REQUIRED="off", MFA_REQUIRED_FROM="", MFA_PAUSE_TOKENS=False):
        yield


@pytest.fixture(autouse=True, scope="session")
def _temporary_emails_allowed():
    """Whatever ACCOUNTS__REFUSE_TEMPORARY_EMAILS says: a test of it sets its own."""
    from django.test import override_settings

    with override_settings(REFUSE_TEMPORARY_EMAILS=False):
        yield


@pytest.fixture(autouse=True, scope="session")
def _no_age_asked():
    """Whatever ACCOUNTS__MINIMUM_AGE and ACCOUNTS__STORE_AGE_CHECK say: a test of them sets its own."""
    from django.test import override_settings

    with override_settings(MINIMUM_AGE=0, STORE_AGE_CHECK=False):
        yield


@pytest.fixture(autouse=True, scope="session")
def _self_deletion_on():
    """Whatever ACCOUNTS__SELF_DELETION the environment holds: a test of it off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(ACCOUNT_SELF_DELETION=True):
        yield


@pytest.fixture
def self_deletion_off(settings):
    settings.ACCOUNT_SELF_DELETION = False
{%- if cookiecutter.profile_photo != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _profile_photos_on():
    """Whatever ACCOUNTS__PROFILE_PHOTO the environment holds: a test of them off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(PROFILE_PHOTO=True):
        yield


@pytest.fixture
def profile_photos_off(settings):
    settings.PROFILE_PHOTO = False
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _data_export_on():
    """Whatever DATA_EXPORT__* the environment holds: a test of it off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(DATA_EXPORT=True, DATA_EXPORT_EVERY_DAYS=1, DATA_EXPORT_KEEP_DAYS=7):
        yield


@pytest.fixture
def data_export_off(settings):
    settings.DATA_EXPORT = False
{%- endif %}

{%- if cookiecutter.offline != "excluded" %}


@pytest.fixture(autouse=True, scope="session")
def _offline_on():
    """Whatever OFFLINE__* the environment holds: a test of it off asks for the fixture below."""
    from django.test import override_settings

    with override_settings(OFFLINE=True, OFFLINE_DAYS=30):
        yield


@pytest.fixture
def offline_off(settings):
    settings.OFFLINE = False
{%- endif %}


def declare_switched_tasks(monkeypatch, settings, *, oauth_provider_mode):
    """The project's declarations as a deployment with these switches makes them, read afresh."""
    settings.OAUTH_PROVIDER_MODE = oauth_provider_mode
    monkeypatch.setattr(scheduling, "declared", {})
    declarations.declare_switched_tasks()


@pytest.fixture
def every_switch_on(monkeypatch, settings):
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="approval")


@pytest.fixture(autouse=True)
def _clear_cache():
    """Rate limits count in the cache, so an earlier test's requests would starve a later one's."""
    cache.clear()


@pytest.fixture(autouse=True)
def _commit_callbacks_run_where_a_request_would_commit(request, monkeypatch):
    """pytest-django's transaction never commits. A test about the deferral itself keeps the real one."""
    marker = request.node.get_closest_marker("django_db")
    deferral_is_the_subject = "django_capture_on_commit_callbacks" in request.fixturenames
    if marker is None or deferral_is_the_subject or marker.kwargs.get("transaction"):
        yield
        return
    monkeypatch.setattr(transaction, "on_commit", lambda callback, using=None, robust=False: callback())
    yield


@pytest.fixture(autouse=True)
def _tasks_run_in_process(monkeypatch):
    monkeypatch.setitem(celery_app.conf, "task_always_eager", True)
    monkeypatch.setitem(celery_app.conf, "task_eager_propagates", True)
    # Eager mode leaves send_task (a task sent by name, as a scheduled task run now is) to the broker.
    monkeypatch.setattr(
        celery_app,
        "send_task",
        lambda name, args=(), kwargs=None, task_id=None, headers=None, **options: celery_app.tasks[name].apply(
            args, kwargs, task_id=task_id, headers=headers
        ),
    )


@pytest.fixture
def retries_run_in_process(monkeypatch):
    """With propagation on, an eager task raises its retry instead of running it."""
    monkeypatch.setitem(celery_app.conf, "task_eager_propagates", False)


@pytest.fixture(autouse=True)
def _every_write_carries_an_idempotency_key(monkeypatch):
    """Real clients always send one. A test about the header passes its own, or uses `generic`."""
    for method in ("post", "put", "patch", "delete"):
        monkeypatch.setattr(Client, method, _keyed(getattr(Client, method)))


def _keyed(send):
    def write(self, path, *args, headers=None, **kwargs):
        headers = {IdempotencyMixin.idempotency_header: str(uuid.uuid4()), **(headers or {})}
        return send(self, path, *args, headers=headers, **kwargs)

    return write


def give_authentication_records(session, user, records):
    """allauth reads back only records bound to the user they're for. Bound by its own key rather than
    record_authentication(), which would also send authentication_step_completed."""
    if user.pk is not None:
        session[_AUTHENTICATION_METHODS_USER_SESSION_KEY] = user_id_to_str(user)
    session[AUTHENTICATION_METHODS_SESSION_KEY] = list(records)


@pytest.fixture
def a_second_language(settings, db):
    """The project as if it also shipped Turkish, with the language CHECK lifted."""
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]
    with lifted_constraint(User, "users_user_language_choices"):
        yield


def deliver_waiting_notices():
    """What the workers would do: fan out every waiting notice, then send each delivery that's due."""
    pipeline.fan_out()
    for pk in get_delivery_model()._default_manager.filter(state=DeliveryState.PENDING).values_list("pk", flat=True):
        pipeline.send(pk)


def versioned(instance):
    """Read from the database: a sign-in or trigger may have moved the version since the test made it."""
    return {"If-Match": current_concurrency_etag(instance.__class__, instance.pk)}


class _Collected(logging.Handler):
    def __init__(self):
        super().__init__()
        self.lines = []

    def emit(self, record):
        self.lines.append(getattr(record, PAYLOAD))


def _collected_from(logger):
    handler = _Collected()
    logger.addHandler(handler)
    try:
        yield handler.lines
    finally:
        logger.removeHandler(handler)


@pytest.fixture
def logged():
    """Every event `log()` wrote during the test, as the dict it carried."""
    yield from _collected_from(LOGGER)


@pytest.fixture
def audited():
    """The same for `audit()`, whose logger does not propagate to `logged`."""
    yield from _collected_from(AUDIT_LOGGER)


@contextlib.contextmanager
def _storing_in(default):
    """Uploads go to `default` meanwhile. A `FileField` with a callable storage kept the instance from
    import, so those are rebuilt, going in and coming out."""
    from django.apps import apps as django_apps
    from django.db import models
    from django.test import override_settings

    def rebuild():
        for model in django_apps.get_models():
            for field in model._meta.get_fields():
                if isinstance(field, models.FileField) and hasattr(field, "_storage_callable"):
                    field.storage = field._storage_callable()

    try:
        with override_settings(STORAGES={**django_settings.STORAGES, "default": default}):
            rebuild()
            yield
    finally:
        rebuild()


def _a_directory(path):
    return {"BACKEND": "django.core.files.storage.FileSystemStorage", "OPTIONS": {"location": str(path)}}


def _a_bucket():
    """The bundled Garage's, one per test process, made if missing: the app never creates one."""
    from django.core.files.storage import storages

    from apps.common.storages import configured_storage

    suffix = (os.environ.get(name) for name in ("MUTMUT_DB_SUFFIX", "MUTMUT_DB_SLOT", "PYTEST_XDIST_WORKER"))
    bucket = "-".join(filter(None, (config.STORAGE.BUCKET_NAME, "test", *suffix)))
    default = configured_storage(
        "s3",
        bucket_name=bucket,
        endpoint_url=config.STORAGE.ENDPOINT_URL,
        access_key_id=config.STORAGE.ACCESS_KEY_ID,
        secret_access_key=config.STORAGE.SECRET_ACCESS_KEY,
        region_name=config.STORAGE.REGION_NAME,
        addressing_style=config.STORAGE.ADDRESSING_STYLE,
    )
    with _storing_in(default):
        # us-east-1 is the one region S3 takes no LocationConstraint for.
        client = storages["default"].connection.meta.client
        region = storages["default"].region_name
        options = {} if region == "us-east-1" else {"CreateBucketConfiguration": {"LocationConstraint": region}}
        with contextlib.suppress(client.exceptions.BucketAlreadyOwnedByYou):
            client.create_bucket(Bucket=bucket, **options)
    return default


@pytest.fixture(autouse=True, scope="session")
def _a_storage_of_its_own(tmp_path_factory):
    """Wherever STORAGE__BACKEND keeps uploads, this run's own: a file a test writes outlives its
    rolled-back row."""
    if config.STORAGE.BACKEND == "disk":
        default = _a_directory(tmp_path_factory.mktemp("media"))
    else:
        default = _a_bucket()
    with _storing_in(default):
        yield


@pytest.fixture
def on_disk(tmp_path):
    """Uploads on disk for this test, whichever backend the project runs: both are always tested."""
    with _storing_in(_a_directory(tmp_path)):
        yield


@pytest.fixture
def in_a_bucket():
    """Uploads in the bundled Garage for this test, whichever backend the project runs."""
    with _storing_in(_a_bucket()):
        yield


# On the settings object, not a module global: mutmut re-imports this file mid-run, after
# pytest-django has already replaced the live name with the test one.
if not hasattr(django_settings, "_ORIGINAL_DATABASE_NAMES"):
    django_settings._ORIGINAL_DATABASE_NAMES = {
        alias: database["NAME"] for alias, database in django_settings.DATABASES.items()
    }
_DATABASE_NAMES = django_settings._ORIGINAL_DATABASE_NAMES


def _refuse_a_drifted_template(template):
    """A stale template runs the suite against a schema nobody wrote, and the suite still passes."""
    import psycopg
    from django.db.migrations.loader import MigrationLoader

    # Every installed app's migrations, not just this project's files.
    on_disk = set(MigrationLoader(None, ignore_no_migrations=True).disk_migrations)
    database = django_settings.DATABASES["default"]
    arguments = {
        "host": database["HOST"],
        "port": database["PORT"] or 5432,
        "user": database["USER"],
        "password": database["PASSWORD"],
        "dbname": template,
        "autocommit": True,
    }
    try:
        with psycopg.connect(**arguments) as connection:
            applied = set(connection.execute("SELECT app, name FROM django_migrations").fetchall())
    except psycopg.Error as error:
        raise pytest.UsageError(
            f"MUTMUT_DB_TEMPLATE names {template!r}, which cannot be read ({error}). Build it with "
            "`python scripts/mutation_template.py build`, or unset the variable to migrate instead."
        ) from error
    missing = sorted(f"{app}.{name}" for app, name in on_disk - applied)
    if missing:
        raise pytest.UsageError(
            f"the template {template!r} was built before {', '.join(missing[:3])}"
            f"{'' if len(missing) <= 3 else f' and {len(missing) - 3} more'}, so every session would "
            "copy a schema that is not the one the migrations build. Rebuild it with "
            "`python scripts/mutation_template.py build`."
        )


def pytest_collection_modifyitems(items):
    """The Docker bind mount sometimes lists a directory entry twice under many xdist workers, so pytest collects
    that file twice: the run aborts when workers disagree, or runs those tests twice. No id is legitimately
    collected twice."""
    seen = set()
    items[:] = [item for item in items if not (item.nodeid in seen or seen.add(item.nodeid))]


def _claim_a_slot():
    """A number no other mutant running now holds, for the database and bucket it uses: sharing one, they fail each
    other's tests, which reads as a kill. The lock goes with the process, however it ends."""
    directory = Path(tempfile.gettempdir()) / "{{ cookiecutter.project_slug }}-mutation-slots"
    directory.mkdir(exist_ok=True)
    for slot in itertools.count():
        lock = (directory / str(slot)).open("w")
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            lock.close()
        else:
            return str(slot), lock


def pytest_configure(config):
    """A run may only reuse a database it cloned itself. Here, not in a fixture: a fixture error fails
    every test, which a mutation run scores as a kill."""
    if os.environ.get("MUTANT_UNDER_TEST"):
        os.environ["MUTMUT_DB_SLOT"], config.mutation_slot = _claim_a_slot()
    template = os.environ.get("MUTMUT_DB_TEMPLATE")
    if template:
        # A mutation run already ran `mutation_template.py check` once; only the xdist controller asks.
        if not os.environ.get("MUTMUT_DB_SUFFIX") and not os.environ.get("PYTEST_XDIST_WORKER"):
            _refuse_a_drifted_template(template)
        # Not `--reuse-db` in pyproject.toml: there it would also reach an ordinary run.
        config.option.reuse_db = True
        return
    # The session building the template reuses without one.
    if os.environ.get("MUTMUT_TEMPLATE_BUILD"):
        return
    if config.getvalue("reuse_db") and os.environ.get("MUTMUT_DB_SUFFIX"):
        raise pytest.UsageError(
            "a mutation run (MUTMUT_DB_SUFFIX is set) passed --reuse-db without MUTMUT_DB_TEMPLATE. "
            "Build one with `python scripts/mutation_template.py build`, or drop --reuse-db and pay "
            "for a database per session."
        )


@pytest.fixture(scope="session")
def django_db_modify_db_settings(django_db_modify_db_settings_xdist_suffix):
    """Read here, not in settings, which is imported once before any mutmut child forks."""
    suffix = "_".join(filter(None, (os.environ.get(name) for name in ("MUTMUT_DB_SUFFIX", "MUTMUT_DB_SLOT"))))
    template = os.environ.get("MUTMUT_DB_TEMPLATE")
    if not suffix and not template:
        return
    worker = os.environ.get("PYTEST_XDIST_WORKER")
    for alias, name in _DATABASE_NAMES.items():
        test_name = "_".join(part for part in (f"test_{name}", suffix, worker) if part)
        django_settings.DATABASES[alias].setdefault("TEST", {})["NAME"] = test_name
        # The live connection's copy, taken before any fixture, is what the database is created from.
        connections[alias].settings_dict.setdefault("TEST", {})["NAME"] = test_name
        # Postgres truncates a longer identifier rather than refusing it.
        if len(test_name) > 63:
            raise pytest.UsageError(
                f"the test database name {test_name!r} is {len(test_name)} characters, past "
                "Postgres's limit of 63 - shorten MUTMUT_DB_SUFFIX."
            )
        if template:
            _clone_template(template, test_name, django_settings.DATABASES[alias], name)


def _clone_template(template, into, database, maintenance_name):
    """Runs before pytest-django's setup, so `--reuse-db` finds this copy rather than building one."""
    import psycopg

    connection_arguments = {
        "host": database["HOST"],
        "port": database["PORT"] or 5432,
        "user": database["USER"],
        "password": database["PASSWORD"],
        # Never the live one: after the first session that is the database about to be dropped.
        "dbname": maintenance_name,
        "autocommit": True,
    }
    with psycopg.connect(**connection_arguments) as maintenance:
        # Postgres refuses to copy or drop a database anything is connected to.
        for target in (template, into):
            maintenance.execute(
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = %s AND pid <> pg_backend_pid()",
                (target,),
            )
        maintenance.execute(f'DROP DATABASE IF EXISTS "{into}"')
        maintenance.execute(f'CREATE DATABASE "{into}" TEMPLATE "{template}"')


# No test may write it: concurrent sessions share one tree, and a truncate-then-write race empties it.
_PYPROJECT = Path(__file__).resolve().parent / "pyproject.toml"
MUTMUT_TABLE = "[tool.mutmut]"


@pytest.fixture(autouse=True)
def _fail_a_test_that_destroys_the_tree_configuration():
    """The table rather than the bytes, because mutmut itself writes this file mid-run."""
    yield
    assert MUTMUT_TABLE in _PYPROJECT.read_text(), (
        f"{_PYPROJECT.name} lost its {MUTMUT_TABLE} table during this test. Several sessions can "
        "share one tree, so a write here races the others' reads and can empty the "
        "file - after which every import raises and each mutant is recorded as killed. Point "
        "whatever this test writes at a copy in tmp_path instead."
    )
