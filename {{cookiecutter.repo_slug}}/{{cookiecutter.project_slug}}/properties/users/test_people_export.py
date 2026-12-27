"""An export holds the rows its filters find and the columns that were asked for, whoever and whatever they are, and
nobody gets one who may not."""

import csv
import datetime
import io
import uuid
from types import SimpleNamespace

import pytest
from allauth.account.models import EmailAddress
from allauth.mfa.models import Authenticator
from django.contrib.auth.models import Permission as PermissionRow
from django.db import transaction
from django.test import Client, override_settings
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.tasks.declarations import declaration_of
from isik.django.tabular import Related

from apps.common.links import api_path
{%- if cookiecutter.legal_documents != "excluded" %}
from apps.documents.acceptances import accept_documents_in_force
from apps.documents.tests.conftest import published
{%- endif %}
from apps.notifications.models import Notice
from apps.tasks.models.task_run import TaskRun
from apps.users import names, people_export
from apps.users.models import Label, UserLabel
from apps.users.models.user import User
from conftest import deliver_waiting_notices


pytestmark = pytest.mark.django_db
RUNS = api_path("tasks:task-runs-list")
EXPORT = "users:export:people"
KEYS = people_export.PEOPLE.offered_keys(None)
RELATED = [each.key for each in people_export.PEOPLE.columns if isinstance(each, Related)]


def _somebody(**fields):
    token = uuid.uuid4().hex
    return User.objects.create_user(username=token, email=f"{token}@example.test", **fields)


def _exporter(*, staff=True, holds=True):
    person = _somebody(is_staff=staff)
    if holds:
        person.user_permissions.add(PermissionRow.objects.get(codename=EXPORT))
    client = Client()
    client.force_login(person)
    return person, client


def _file(client, run):
    answer = client.get(api_path("tasks:task-runs-download", run["id"]))
    said = b"".join(answer.streaming_content) if answer.streaming else answer.content
    return list(csv.reader(io.StringIO(said.decode())))


@given(
    keys=st.lists(st.sampled_from(KEYS), unique=True, min_size=1),
    numbered=st.sets(st.sampled_from(RELATED)),
    labels=st.integers(0, people_export.MOST + 2),
    known=st.booleans(),
)
@example(keys=KEYS, numbered=set(RELATED), labels=people_export.MOST + 2, known=True)
@example(keys=KEYS, numbered=set(), labels=1, known=False)
def test_a_file_has_a_row_for_whoever_was_found_and_a_column_for_all_that_was_asked(keys, numbered, labels, known):
    exporter, client = _exporter()
    bob = _somebody(first_name="=Bob", last_name="Ross")
    _somebody()
    if known:
        EmailAddress.objects.create(user=bob, email=bob.email, primary=True, verified=True)
        Authenticator.objects.create(user=bob, type=Authenticator.Type.TOTP, data={})
{%- if cookiecutter.legal_documents != "excluded" %}
        published("terms-of-service")
        accept_documents_in_force(bob)
{%- endif %}
    for number in range(labels):
        label = Label.objects.create(slug=f"{uuid.uuid4().hex}"[:20], name=f"label {number:02} {uuid.uuid4().hex[:6]}")
        UserLabel.objects.create(user=bob, label=label, added_by=exporter if number % 2 else None)
    laid = [each for each in RELATED if each in numbered and any(key.startswith(f"{each}.") for key in keys)]

    with override_settings(PEOPLE_EXPORT=True):
        kwargs = {"columns": keys, "numbered": laid, "filters": f"search={bob.username}"}
        started = client.post(RUNS, {"task": people_export.NAME, "kwargs": kwargs}, content_type="application/json")
        assert started.status_code == 201, started.json()
        header, *rows = _file(client, started.json())

    run = TaskRun.objects.get(pk=started.json()["id"])
    assert len(rows) == 1
    assert len(rows[0]) == len(header) == len(set(header))
    assert run.result == {"rows": 1, "columns": len(header)}
    read = dict(zip(header, rows[0], strict=True))
    if "name" in keys:
        assert read["Name"] == "'=Bob Ross"
    if "email_confirmed" in keys:
        assert read["Email confirmed"] == ("Yes" if known else "No")
    if "second_factor" in keys:
        assert read["Two-factor authentication"] == ("Yes" if known else "No")
    if "labellings.added_by" in keys and "labellings" not in laid:
        adders = [names.label(exporter) if number % 2 else "" for number in range(labels)]
        assert people_export.SEPARATOR.join(adders) in rows[0]
    if "labellings.label__name" in keys and "labellings" in laid:
        numbers = min(labels, people_export.MOST)
        assert [number for number in range(1, 23) if f"Label {number}" in header] == list(range(1, numbers + 1))
        assert ("Label, the rest" in header) == (labels > people_export.MOST)


@given(on=st.booleans(), staff=st.booleans(), holds=st.booleans())
@example(on=True, staff=True, holds=True)
@example(on=False, staff=True, holds=True)
@example(on=True, staff=False, holds=True)
@example(on=True, staff=True, holds=False)
def test_it_takes_the_switch_the_permission_and_seeing_everybody(on, staff, holds):
    person, client = _exporter(staff=staff, holds=holds)
    body = {"task": people_export.NAME, "kwargs": {"columns": ["email"], "numbered": [], "filters": ""}}

    with override_settings(PEOPLE_EXPORT=on), transaction.atomic():
        columns = client.get(api_path("users:users-columns"))
        started = client.post(RUNS, body, content_type="application/json")

    assert (columns.status_code == 200) == (on and holds)
    assert (started.status_code == 201) == (on and staff and holds)
    assert TaskRun.objects.filter(person_id=str(person.pk)).exists() == (on and staff and holds)


@given(
    until=st.none() | st.datetimes(datetime.datetime(2030, 1, 1), timezones=st.just(datetime.UTC)),
    done=st.booleans(),
)
@example(until=None, done=False)
@example(until=datetime.datetime(2030, 1, 1, tzinfo=datetime.UTC), done=True)
def test_its_maker_hears_how_it_went_and_until_when_the_file_is_there(until, done):
    maker = _somebody()
    declared = declaration_of(people_export.NAME)
    tell = declared.on_done if done else declared.on_failed

    tell(SimpleNamespace(person_id=str(maker.pk), file_expires_at=until))
    deliver_waiting_notices()

    notice = Notice.objects.get(kind__name="people_export", snapshot__user=str(maker.pk))
    assert notice.variant == ("ready" if done else "failed")
    assert notice.snapshot["until"] == (until and until.date().isoformat())


@given(days=st.none() | st.integers(1, 3650), language=st.sampled_from([None, "", "en"]))
@example(days=None, language=None)
@example(days=7, language="en")
def test_a_length_is_days_and_a_file_is_in_its_makers_language(days, language):
    assert people_export._days(days) == (None if days is None else datetime.timedelta(days=days))
    maker = None if language is None else User(language=language)
    assert people_export._language(maker) == language
