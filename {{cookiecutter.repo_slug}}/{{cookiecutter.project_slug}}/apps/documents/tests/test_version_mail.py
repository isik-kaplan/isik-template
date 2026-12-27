"""A published version is mailed to every active account once, a batch at a time, whatever stops it halfway."""

from datetime import timedelta

import pgtrigger
import pytest
from allauth.account.models import EmailAddress
from django.conf import settings as project
from django.core import mail
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone, translation
from django.utils.formats import date_format
from isik.django.apps.notifications.kinds import rendered, text_of
from isik.django.apps.tasks.declarations import NOTHING_DONE
from isik.django.scheduling import Source, StaffMay, declared_tasks

from apps.common.links import api_path
from apps.documents import declarations, tasks
from apps.documents.models.version_mailing import VersionMailing
from apps.documents.tasks import mail_new_legal_versions
from apps.documents.tests.conftest import published
from apps.notifications.models import Notice
from apps.users.models.user import User
from conftest import declare_switched_tasks, deliver_waiting_notices, versioned


pytestmark = pytest.mark.django_db

PAGE = f"{project.FRONTEND_ORIGIN}/docs/legal/terms-of-service/v1"


def _person(name, **fields):
    """Somebody who has signed in, so the address is theirs."""
    return User.objects.create_user(
        email=f"{name}@example.test", **{"last_login": timezone.now(), "language": "en", **fields}
    )


def _run():
    mail_new_legal_versions()
    deliver_waiting_notices()


def _mailed():
    return sorted(address for sent in mail.outbox for address in sent.to)


def _words(text):
    return " ".join(text.split())


def test_the_mail_names_the_document_what_changed_and_where_to_read_it():
    person = _person("jane")
    published(note=" The <fees>.\nThe address. ")

    _run()

    (sent,) = mail.outbox
    html = sent.alternatives[0][0]
    assert (sent.to, sent.subject) == ([person.email], "New version: Terms of Service")
    said = f"Version 1 of the {project.PROJECT_NAME} Terms of Service is published. It is in force now."
    assert f"{said} What changed: The <fees>. The address. {PAGE} Thank you" in _words(sent.body)
    assert said in _words(html)
    assert "What changed:" in html
    assert "The &lt;fees&gt;.<br" in html
    assert "<fees>" not in html
    assert f'href="{PAGE}"' in html
    assert "Read it" in html
    (notice,) = Notice.objects.filter(kind__name="new_legal_version")
    assert notice.snapshot == {
        "user": str(person.pk),
        "title": "Terms of Service",
        "label": "1",
        "note": "The <fees>.\nThe address.",
        "in_force_from": None,
        "page": PAGE,
    }
    kind = text_of("new_legal_version")
    assert rendered(kind.message, notice.snapshot, None) == "Version 1 of Terms of Service is published."
    assert str(kind.label) == "New versions of legal documents"
    assert str(kind.description) == "When a new version of a legal document is published. You can't turn this off."


def test_a_version_with_no_note_says_nothing_of_what_changed():
    _person("jane")
    published(note=" ")

    _run()

    assert "What changed" not in mail.outbox[0].body + mail.outbox[0].alternatives[0][0]


def test_one_dated_ahead_names_the_day_and_nothing_more_is_sent_on_it(monkeypatch):
    _person("jane")
    day = timezone.now() + timedelta(days=30)
    published(effective_at=day)

    _run()

    said = f"It is in force from {date_format(timezone.localtime(day), 'DATE_FORMAT')}."
    assert said in mail.outbox[0].body
    assert said in mail.outbox[0].alternatives[0][0]
    assert "in force now" not in mail.outbox[0].body

    monkeypatch.setattr("apps.documents.tasks.timezone.now", lambda: day + timedelta(minutes=1))
    _run()
    assert len(mail.outbox) == 1


def test_one_whose_day_comes_as_it_is_mailed_is_in_force_now(monkeypatch):
    _person("jane")
    day = timezone.now() + timedelta(days=30)
    published(effective_at=day)
    monkeypatch.setattr("apps.documents.tasks.timezone.now", lambda: day)

    mail_new_legal_versions()

    assert Notice.objects.get(kind__name="new_legal_version").snapshot["in_force_from"] is None


def test_every_version_is_mailed_whether_or_not_it_asks_for_agreement():
    _person("jane")
    published(requires_reacceptance=False)
    published("privacy-policy")

    _run()

    assert [sent.subject for sent in mail.outbox] == ["New version: Terms of Service", "New version: Privacy Policy"]


def test_a_batch_a_run_until_everybody_has_it_once(monkeypatch, logged):
    monkeypatch.setattr(tasks, "AT_ONCE", 2)
    people = [_person(f"person-{number}") for number in range(4)]
    version = published()

    counts, reached = [], []
    for _ in range(4):
        _run()
        counts.append(len(mail.outbox))
        mailing = VersionMailing.objects.get(version=version)
        reached.append((mailing.last_user, mailing.finished_at is not None))

    assert counts == [2, 4, 4, 4]
    assert _mailed() == [person.email for person in people]
    assert reached == [(people[1].pk, False), (people[3].pk, False), (None, True), (None, True)]
    lines = [line for line in logged if line["event"] == "documents.new_version_mailed"]
    assert [(line["document"], line["label"], line["people"], line["finished"]) for line in lines] == [
        ("terms-of-service", "1", 2, False),
        ("terms-of-service", "1", 2, False),
        ("terms-of-service", "1", 0, True),
    ]


def test_each_version_gets_a_batch_of_its_own_a_run(monkeypatch):
    monkeypatch.setattr(tasks, "AT_ONCE", 3)
    people = [_person(f"person-{number}") for number in range(4)]
    published()
    published("privacy-policy")

    assert mail_new_legal_versions() == 6

    assert set(VersionMailing.objects.values_list("last_user", "finished_at")) == {(people[2].pk, None)}


def test_a_version_everybody_has_costs_a_run_nothing(django_assert_num_queries):
    published()
    _run()

    with django_assert_num_queries(1):
        assert mail_new_legal_versions() is NOTHING_DONE


def test_a_minutes_batch_is_a_hundred():
    assert tasks.AT_ONCE == 100


def test_a_run_that_fails_halfway_mails_nobody_twice(monkeypatch):
    people = [_person(f"person-{number}") for number in range(3)]
    published()
    raising, raised = tasks.raise_notice, []

    def fails_on_the_third(*args, **kwargs):
        raised.append(args)
        if len(raised) == 3:
            raise RuntimeError("the worker died")
        return raising(*args, **kwargs)

    monkeypatch.setattr(tasks, "raise_notice", fails_on_the_third)
    with pytest.raises(RuntimeError, match="^the worker died$"):
        mail_new_legal_versions()
    # What it had written went with it.
    assert not Notice.objects.filter(kind__name="new_legal_version").exists()

    _run()
    _run()

    assert _mailed() == [person.email for person in people]


def test_only_active_accounts_from_before_whose_address_was_proved_are_mailed():
    _person("inactive", is_active=False)
    _person("unproved", last_login=None)
    _person("staff", last_login=None, is_staff=True)
    proved = _person("proved", last_login=None)
    EmailAddress.objects.create(user=proved, email=proved.email, verified=True)
    published()
    late = _person("late")
    # The database's clock stands still in a test's transaction, so the later signup is put a moment on.
    with pgtrigger.ignore():
        User.objects.filter(pk=late.pk).update(created_at=timezone.now() + timedelta(seconds=1))

    _run()

    assert _mailed() == ["proved@example.test", "staff@example.test"]


def test_it_is_written_in_their_own_language(monkeypatch, a_second_language):
    monkeypatch.setattr(
        declarations.LegalDocuments,
        "TERMS_OF_SERVICE",
        declarations.LegalDocument("terms-of-service", _TitleInTheLanguage()),
    )
    _person("turk", language="tr")
    _person("unset", language="")
    published(effective_at=timezone.now() + timedelta(days=30))

    with translation.override("tr"):
        _run()

    assert [notice.snapshot["title"] for notice in Notice.objects.order_by("pk")] == ["title in tr", "title in en"]


class _TitleInTheLanguage:
    def __str__(self):
        return f"title in {translation.get_language()}"


def test_nothing_goes_out_while_off_and_it_goes_on_once_back(settings):
    _person("jane")
    published()

    settings.LEGAL_DOCUMENTS_ENABLED = False
    _run()
    assert mail.outbox == []

    settings.LEGAL_DOCUMENTS_ENABLED = True
    _run()
    assert _mailed() == ["jane@example.test"]


def test_a_document_no_longer_declared_is_not_mailed_about(monkeypatch):
    _person("jane")
    published()
    monkeypatch.setattr(declarations, "LegalDocuments", type("None_", (), {}))

    _run()

    assert mail.outbox == []


def test_a_batch_another_run_took_first_is_left_alone():
    _person("jane")
    version = published()
    VersionMailing.objects.filter(version=version).update(finished_at=timezone.now())

    assert tasks._mail_a_batch(VersionMailing.objects.get(version=version).pk) == 0

    assert not Notice.objects.filter(kind__name="new_legal_version").exists()


def test_a_run_never_waits_for_another_still_mailing():
    published()

    with CaptureQueriesContext(connection) as queries:
        mail_new_legal_versions()

    assert any("FOR UPDATE SKIP LOCKED" in query["sql"] for query in queries)


def test_a_draft_is_mailed_to_nobody_and_publishing_from_the_admin_is(client, writer):
    draft = published().new_draft()
    VersionMailing.objects.all().delete()
    writer.last_login = timezone.now()
    writer.save()
    assert not VersionMailing.objects.exists()

    url = api_path("documents:document-versions-publish", draft.pk)
    assert client.post(url, headers=versioned(draft)).status_code == 200
    _run()

    assert [sent.to for sent in mail.outbox] == [[writer.email]]
    assert f"{project.FRONTEND_ORIGIN}/docs/legal/terms-of-service/v2" in mail.outbox[0].body


def test_a_label_is_quoted_in_its_page():
    version = published()
    version.label = "2/a b"

    assert version.page == f"{project.FRONTEND_ORIGIN}/docs/legal/terms-of-service/v2%2Fa%20b"


def test_it_is_not_among_the_notifications_people_choose(client, signed_in):
    listed = {kind["kind"] for kind in client.get("/v0/notifications/kinds/").json()}

    assert "account_changed" in listed
    assert "new_legal_version" not in listed


def test_it_runs_each_minute_while_the_documents_are_on(monkeypatch, settings):
    settings.LEGAL_DOCUMENTS_ENABLED = True
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")
    task = declared_tasks()["mail_new_legal_versions"]
    assert (task.task, task.crontab, task.on_restart) == ("mail_new_legal_versions", "* * * * *", Source.DATABASE)
    assert task.staff_may == StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW
    assert str(task.title) == "Mail people about new legal versions"
    assert str(task.description) == (
        "Tells everybody with an account about a newly published version of a legal document, a hundred at a time. "
        "Finds nothing to do once they all know."
    )

    settings.LEGAL_DOCUMENTS_ENABLED = False
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")
    assert "mail_new_legal_versions" not in declared_tasks()
