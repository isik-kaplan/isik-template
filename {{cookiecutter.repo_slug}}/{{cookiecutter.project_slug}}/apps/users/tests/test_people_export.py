"""People as a spreadsheet: who may have one, which rows and columns it holds, and what its maker hears."""

import csv
import datetime
import io

import pytest
from allauth.account.models import EmailAddress
from allauth.mfa.models import Authenticator
from django.contrib.auth.models import Permission as PermissionRow
from django.core import mail
from isik.django.apps.tasks.declarations import declaration_of

from apps.common.links import api_path
{%- if cookiecutter.legal_documents != "excluded" %}
from apps.documents.acceptances import accept_documents_in_force
from apps.documents.tests.conftest import published
{%- endif %}
from apps.notifications.models import InboxItem, Notice
from apps.tasks.models.task_run import TaskRun
from apps.users import names, people_export
from apps.users.models import Group, Label, UserLabel
from apps.users.models.user import User
from conftest import deliver_waiting_notices


pytestmark = pytest.mark.django_db
NAME = people_export.NAME
COLUMNS, PREVIEW = api_path("users:users-columns"), api_path("users:users-preview")
RUNS = api_path("tasks:task-runs-list")


@pytest.fixture(autouse=True)
def switched_on(settings):
    settings.PEOPLE_EXPORT = True


@pytest.fixture
def exporter(signed_in):
    signed_in.is_staff = True
    signed_in.save()
    signed_in.user_permissions.add(PermissionRow.objects.get(codename="users:export:people"))
    return signed_in


@pytest.fixture
def ask(client):
    def make(**kwargs):
        return client.post(RUNS, {"task": NAME, "kwargs": kwargs}, content_type="application/json")

    return make


def _rows(client, run):
    answer = client.get(api_path("tasks:task-runs-download", run["id"]))
    said = b"".join(answer.streaming_content) if answer.streaming else answer.content
    return list(csv.reader(io.StringIO(said.decode())))


def test_the_file_holds_whom_the_filters_find_and_only_its_maker_has_it(client, exporter, ask):
    User.objects.create_user(username="bob", email="bob@example.test", first_name="Bob", last_name="Ross")
    User.objects.create_user(username="carol", email="carol@example.test")

    started = ask(columns=["name", "email"], numbered=[], filters="search=bob")

    assert started.status_code == 201, started.json()
    run = TaskRun.objects.get(pk=started.json()["id"])
    assert (run.state, run.result, run.error) == ("succeeded", {"rows": 1, "columns": 2}, "")
    assert _rows(client, started.json()) == [["Name", "Email"], ["Bob Ross", "bob@example.test"]]

    other = User.objects.create_superuser(username="root", email="root@example.test", password="x")
    client.force_login(other)
    assert client.get(api_path("tasks:task-runs-download", run.pk)).status_code in (403, 404)


def test_its_maker_hears_that_it_is_ready_and_until_when(client, exporter, ask):
    ask(columns=["email"], numbered=[], filters="")
    deliver_waiting_notices()

    assert InboxItem.objects.filter(user=exporter).exists()
    run, notice = TaskRun.objects.get(task_name=NAME), Notice.objects.get(kind__name="people_export")
    assert (notice.variant, notice.snapshot["until"]) == ("ready", run.file_expires_at.date().isoformat())
    assert "/people/exports" in mail.outbox[-1].body


def test_a_failed_one_says_so_and_has_no_day(exporter):
    run = TaskRun(task_name=NAME, person_id=str(exporter.pk), state="failed")

    declaration_of(NAME).on_failed(run)
    deliver_waiting_notices()

    notice = Notice.objects.get(kind__name="people_export")
    assert (notice.variant, notice.snapshot["until"]) == ("failed", None)


def test_somebody_who_may_not_export_neither_starts_one_nor_sees_its_columns(client, signed_in, ask):
    signed_in.is_staff = True
    signed_in.save()

    assert ask(columns=["email"], numbered=[], filters="").status_code == 403
    for url in (COLUMNS, PREVIEW):
        refused = client.get(url)
        assert refused.status_code == 403
        assert "users:export:people" in str(refused.json())


@pytest.mark.parametrize("missing", ["switch", "everybody"])
def test_it_takes_the_switch_and_seeing_everybody(client, exporter, ask, settings, missing):
    if missing == "switch":
        settings.PEOPLE_EXPORT = False
        assert client.get(COLUMNS).json()["code"] == "switched_off"
    else:
        exporter.is_staff = False
        exporter.save()

    refused = ask(columns=["email"], numbered=[], filters="")
    assert (refused.status_code, refused.json()["code"]) == (400, "start_refused")
    assert not TaskRun.objects.filter(task_name=NAME).exists()


def test_the_columns_leave_out_every_secret(client, exporter):
    groups = client.get(COLUMNS).json()["groups"]

    assert [group["label"] for group in groups] == [
        "Person",
        "Account",
        "Dates",
        "Groups",
        "Labels",
{%- if cookiecutter.legal_documents != "excluded" %}
        "Documents",
{%- endif %}
    ]
    offered = {column["key"] for group in groups for column in group["columns"]}
    assert not offered & {"password", "session_key", "date_of_birth", "authenticator_set", "last_login_ip"}


def _labelled(person, *labels, by=None):
    for name in labels:
        label = Label.objects.create(slug=name.replace(" ", "-"), name=name)
        UserLabel.objects.create(user=person, label=label, added_by=by)


def test_the_preview_reads_everything_there_is_of_somebody(client, exporter):
    bob = User.objects.create_user(username="bob", email="bob@example.test", first_name="=SUM(1)", language="en")
    EmailAddress.objects.create(user=bob, email="bob@example.test", primary=True, verified=True)
    Authenticator.objects.create(user=bob, type=Authenticator.Type.TOTP, data={})
    bob.groups.add(Group.objects.create(name="Editors"))
    # Added in the other order than the alphabet's.
    _labelled(bob, "vip", "early", by=exporter)
    _labelled(bob, "plain")

    chosen = [
        "name",
        "email_confirmed",
        "language",
        "second_factor",
        "memberships.group__name",
        "labellings.label__name",
        "labellings.added_by",
    ]
    said = client.get(PREVIEW, {"search": "bob@", "tabular_columns": chosen, "tabular_numbered": ["labellings"]}).json()

    (row,) = said["rows"]
    assert said["total"] == 1
    # A name that would run as a formula is only text.
    assert row[:5] == ["'=SUM(1)", "Yes", "English", "Yes", "Editors"]
    # Oldest first, each with who added it.
    assert row[5:] == ["vip", names.label(exporter), "early", names.label(exporter), "plain", ""]
{%- if cookiecutter.legal_documents != "excluded" %}


def test_the_documents_somebody_agreed_to_come_with_their_version(client, exporter):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    published("terms-of-service")
    published("privacy-policy")
    accept_documents_in_force(bob)
    agreed = [
        (each.text.version.document.title, each.text.version.label) for each in bob.acceptances.order_by("accepted_at")
    ]

    chosen = ["acceptances.document", "acceptances.text__version__label"]
    said = client.get(PREVIEW, {"search": "bob@", "tabular_columns": chosen}).json()

    assert agreed
    assert said["rows"] == [["; ".join(each) for each in zip(*agreed, strict=True)]]
{%- endif %}


def test_past_twenty_the_rest_share_a_column(client, exporter):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    labels = [f"label {number:02}" for number in range(22)]
    _labelled(bob, *labels)

    said = client.get(
        PREVIEW,
        {"search": "bob", "tabular_columns": ["labellings.label__name"], "tabular_numbered": ["labellings"]},
    ).json()

    assert len(said["header"]) == 21
    assert said["rows"] == [[*labels[:20], "label 20; label 21"]]


@pytest.mark.parametrize(("primary", "verified"), [(True, False), (False, True)])
def test_an_address_is_confirmed_only_as_their_own_and_proven(primary, verified):
    bob = User.objects.create_user(username="bob", email="bob@example.test")
    EmailAddress.objects.create(user=bob, email="bob@example.test", primary=primary, verified=verified)

    assert people_export._email_confirmed(bob) is False


def test_a_file_is_named_by_the_day_it_was_asked_for():
    asked = datetime.datetime(2030, 1, 2, 12, tzinfo=datetime.UTC)
    assert people_export._filename(TaskRun(created_at=asked)) == "people-2030-01-02.csv"


def test_it_is_written_in_its_makers_language():
    assert people_export._language(User(language="en")) == "en"
    assert people_export._language(None) is None


def test_a_length_of_days_or_none():
    assert people_export._days(None) is None
    assert people_export._days(7) == datetime.timedelta(days=7)
