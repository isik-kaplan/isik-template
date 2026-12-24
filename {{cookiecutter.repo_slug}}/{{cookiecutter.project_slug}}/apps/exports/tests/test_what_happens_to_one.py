"""What people are told of a copy, in which language it is written, and when it goes."""

from datetime import timedelta

import pytest
from django.apps import apps
from django.conf import settings as django_settings
from django.core import mail
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.utils import timezone, translation
from isik.django.apps.accounts.deletion import delete_account
from isik.django.apps.exports.backends import Zip
from isik.django.apps.exports.bases import ExportStatus
from isik.django.apps.exports.exporting import build_export, request_export, sweep_exports
from isik.django.apps.notifications.kinds import rendered, text_of
from isik.django.scheduling import declared_tasks

from apps.exports.models import DataExport
from apps.exports.tests.conftest import an_export
from apps.notifications.models import InboxItem, Notice
from apps.users.deletion import DELETION_BACKENDS
from apps.users.models.user import User
from conftest import deliver_waiting_notices

from {{ cookiecutter.project_slug }}.celery import app as celery_app


PAGE = f"{django_settings.FRONTEND_ORIGIN}/profile/details#data-export"


@pytest.fixture
def unwritable(monkeypatch):
    def write(self, export, out):
        raise OSError("no room")

    monkeypatch.setattr(Zip, "write", write)


@pytest.mark.django_db
def test_when_ready_they_are_told_where_to_download_it(alice):
    export = request_export(alice)
    export.refresh_from_db()
    until = export.expires_at.date().isoformat()

    deliver_waiting_notices()

    assert Notice.objects.get(kind__name="data_export").snapshot == {
        "user": str(alice.pk),
        "by_staff": False,
        "until": until,
        "page": PAGE,
    }
    (item,) = InboxItem.objects.filter(user=alice)
    assert item.kind.name == "data_export"
    (sent,) = mail.outbox
    assert (sent.to, sent.subject) == ([alice.email], "A copy of your data is ready")
    said = " ".join(sent.body.split())
    assert f"The copy of your {django_settings.PROJECT_NAME} data you asked for is ready." in said
    assert f"Sign in and download it from your profile until {until}, when it is deleted. {PAGE}" in said
    assert "If you didn't ask for it, somebody else may be signed in as you" in said
    # Never the file, by its name or its address.
    assert str(export.pk) not in sent.body + str(sent.alternatives)


@pytest.mark.django_db
def test_staffs_goes_to_the_persons_own_address_and_says_whose_doing_it_was(alice, bob):
    request_export(alice, asked_by=bob)

    deliver_waiting_notices()

    (sent,) = mail.outbox
    assert sent.to == [alice.email]
    said = " ".join(sent.body.split())
    assert f"{django_settings.PROJECT_NAME} staff prepared a copy of your data for you." in said
    assert "If you didn't ask for it" not in said


@pytest.mark.django_db
def test_when_theirs_failed_they_are_told_to_ask_again(alice, unwritable):
    export = request_export(alice)

    export.refresh_from_db()
    assert (export.status, export.error) == ("failed", "OSError: no room")
    deliver_waiting_notices()
    notice = Notice.objects.get(kind__name="data_export")
    assert (notice.variant, notice.snapshot) == ("failed", {"user": str(alice.pk), "page": PAGE})
    (sent,) = mail.outbox
    assert sent.subject == "A copy of your data couldn't be made"
    said = " ".join(sent.body.split())
    assert f"you asked for couldn't be made. Ask for it again from your profile. {PAGE}" in said
    assert "If you didn't ask for it" not in said


@pytest.mark.django_db
def test_when_staffs_failed_the_person_who_never_asked_hears_nothing(alice, bob, unwritable):
    export = request_export(alice, asked_by=bob)

    export.refresh_from_db()
    assert export.status == "failed"
    assert not Notice.objects.exists()


@pytest.mark.parametrize(
    ("variant", "message"),
    [
        ("ready", "A copy of your data is ready. Download it from your profile until 2030-01-02."),
        ("failed", "A copy of your data couldn't be made. Ask for it again from your profile."),
    ],
)
def test_the_inbox_says_which(variant, message):
    assert rendered(text_of("data_export").message, {"until": "2030-01-02"}, variant) == message


@pytest.mark.django_db
@pytest.mark.parametrize(("chosen", "written"), [("tr", "tr"), ("", django_settings.LANGUAGE_CODE)])
def test_its_page_is_in_their_language_and_the_workers_stays(alice, a_second_language, monkeypatch, chosen, written):
    User.objects.filter(pk=alice.pk).update(language=chosen)
    languages = []
    monkeypatch.setattr(Zip, "write", lambda self, export, out: languages.append(translation.get_language()))

    with translation.override("en-gb"):
        request_export(alice)
        assert translation.get_language() == "en-gb"

    assert languages == [written]


@pytest.mark.django_db
def test_the_sweep_deletes_what_has_run_out_and_gives_up_on_a_dead_build(alice, bob):
    name = default_storage.save("exports/old.zip", ContentFile(b"zip"))
    old = an_export(alice, kept=timedelta(0))
    DataExport.objects.filter(pk=old.pk).update(file=name)
    kept = an_export(bob, kept=timedelta(minutes=1))
    now, given = timezone.now(), timedelta(hours=3)
    dead, busy = (an_export(person, ExportStatus.BUILDING) for person in (alice, bob))
    DataExport.objects.filter(pk=dead.pk).update(started_at=now - given)
    DataExport.objects.filter(pk=busy.pk).update(started_at=now - given + timedelta(minutes=1))
    # One no worker ever took up would keep its person from asking again.
    lost = an_export(User.objects.create_user(email="carol@example.test"), ExportStatus.QUEUED, asked=2 * given)

    assert sweep_exports(now) == (1, 2)

    status = dict(DataExport.objects.values_list("pk", "status"))
    assert status == {
        old.pk: "expired",
        kept.pk: "ready",
        dead.pk: "failed",
        busy.pk: "building",
        lost.pk: "failed",
    }
    assert not default_storage.exists(name)


def test_the_sweep_is_scheduled_and_a_build_is_given_up_on_only_once_it_must_be_dead():
    assert declared_tasks()["isik.exports.sweep"].every == timedelta(minutes=15)
    limits = celery_app.conf.task_annotations["isik.exports.build"]
    assert limits == {"time_limit": 1500, "soft_time_limit": 1200}
    assert django_settings.ISIK["DJANGO"]["EXPORTS"]["GIVE_UP_AFTER"] > timedelta(seconds=limits["time_limit"])


@pytest.mark.django_db
@pytest.mark.parametrize("mode", ["erase", "anonymize"])
def test_they_go_with_the_account_files_included(settings, alice, bob, mode):
    accounts = {**settings.ISIK["DJANGO"]["ACCOUNTS"], "DELETION_BACKEND": DELETION_BACKENDS[mode]}
    settings.ISIK = {**settings.ISIK, "DJANGO": {**settings.ISIK["DJANGO"], "ACCOUNTS": accounts}}
    export = build_export(request_export(alice).pk)
    asked_for_bob = an_export(bob, staff=alice)
    assert default_storage.exists(export.file.name)

    delete_account(alice)

    assert not DataExport.objects.filter(user=alice.pk).exists()
    assert not default_storage.exists(export.file.name)
    # Still staff's, though nobody is named any more once the account is erased.
    asked_for_bob.refresh_from_db()
    assert (asked_for_bob.by_staff, asked_for_bob.asked_by_id is None) == (True, mode == "erase")


def test_it_says_who_it_is_of_and_how_it_stands(alice):
    assert str(DataExport(user=alice, status="ready")) == f"{alice.pk} ready"


def test_the_app_listens_for_what_becomes_of_one_once_it_starts(monkeypatch):
    imported = []
    monkeypatch.setattr("apps.exports.apps.import_module", imported.append)

    apps.get_app_config("exports").ready()

    assert imported == ["apps.exports.notices"]
