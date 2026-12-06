"""Whatever the permission's holders send the legal documents' API, it is saved as asked or refused with a 400."""

import io
from datetime import timedelta

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.documents.choices import Status
from PIL import Image

from apps.common.links import api_path
from apps.common.models.attachment import Attachment
from apps.documents import tasks
from apps.documents.acceptances import accept_documents_in_force
from apps.documents.api.serializers import attachment as attachment_serializer
from apps.documents.models.document import Document
from apps.documents.tests.conftest import published, tiptap
from apps.users.models.user import User
from apps.users.permissions import Permission
from conftest import versioned


pytestmark = pytest.mark.django_db

TEXTS = api_path("documents:document-texts-list")
VERSIONS = api_path("documents:document-versions-list")


def _image(format):
    data = io.BytesIO()
    Image.new("RGB", (2, 2), "red").save(data, format)
    return data.getvalue()


@pytest.fixture
def writer(client, db):
    person = User.objects.create_user(email="writer@example.test", username="writer", is_staff=True)
    person.user_permissions.add(PermissionRow.objects.get(codename=Permission.DOCUMENTS_MANAGE_LEGAL))
    client.force_login(person)
    return client


def _draft(published_first):
    """A draft version, after a published one or as the document's first."""
    if published_first:
        return published().new_draft()
    return Document.objects.create(key="terms-of-service").new_draft()


# Markdown the schema can't hold, pinned: a link definition alone is one draw in many.
@example(given_as="markdown", markdown="[x]: https://example.test/", frozen=False)
@given(
    given_as=st.sampled_from(["body", "markdown", "both", "neither"]),
    # Any text, and Markdown the schema can't hold: a link definition alone reads as an empty document.
    markdown=st.text(max_size=60) | st.just("[x]: https://example.test/"),
    frozen=st.booleans(),
)
def test_a_text_is_saved_as_given_or_refused(writer, given_as, markdown, frozen):
    with transaction.atomic():
        version = published() if frozen else _draft(False)
        data = {"version": str(version.pk), "language": "tr" if frozen else "en"}
        if given_as in ("body", "both"):
            data["body"] = tiptap("Kept.")
        if given_as in ("markdown", "both"):
            data["markdown"] = markdown

        response = writer.post(TEXTS, data, content_type="application/json")

        assert response.status_code in (201, 400)
        if frozen or given_as in ("both", "neither"):
            assert response.status_code == 400
        if given_as == "body" and not frozen:
            assert response.status_code == 201
            assert version.texts.get().body == tiptap("Kept.")
        transaction.set_rollback(True)


@given(changes=st.fixed_dictionaries({}, optional={"markdown": st.text(max_size=40), "version": st.just("other")}))
def test_a_texts_change_stays_with_its_draft(writer, changes):
    with transaction.atomic():
        draft = _draft(True)
        text = draft.texts.get()
        other = draft.document.new_draft()
        body = {**changes, **({"version": str(other.pk)} if "version" in changes else {})}

        response = writer.patch(
            api_path("documents:document-texts-detail", text.pk),
            body,
            content_type="application/json",
            headers=versioned(text),
        )

        assert response.status_code in (200, 400)
        if "version" in changes:
            assert response.status_code == 400
        transaction.set_rollback(True)


@given(
    source=st.sampled_from(["none", "existing", "missing"]),
    effective_in=st.one_of(st.none(), st.integers(min_value=-30, max_value=30)),
)
def test_a_draft_starts_from_the_version_asked_or_is_refused(writer, source, effective_in):
    with transaction.atomic():
        published()
        data = {"document": "terms-of-service"}
        if source != "none":
            data["from_version"] = 1 if source == "existing" else 9
        if effective_in is not None:
            data["effective_at"] = (timezone.now() + timedelta(days=effective_in)).isoformat()

        response = writer.post(VERSIONS, data, content_type="application/json")

        assert response.status_code == (400 if source == "missing" else 201)
        if source != "missing":
            assert response.json()["number"] == 2
            assert len(response.json()["texts"]) == (1 if source == "existing" else 0)
        transaction.set_rollback(True)


@given(
    frozen=st.booleans(), document=st.sampled_from(["terms-of-service", "privacy-policy"]), note=st.text(max_size=20)
)
def test_a_versions_change_reaches_a_draft_of_its_own_document_alone(writer, frozen, document, note):
    with transaction.atomic():
        version = published() if frozen else _draft(True)

        response = writer.patch(
            api_path("documents:document-versions-detail", version.pk),
            {"document": document, "note": note.replace("\x00", "")},
            content_type="application/json",
            headers=versioned(version),
        )

        assert response.status_code == (200 if not frozen and document == "terms-of-service" else 400)
        transaction.set_rollback(True)


@given(act=st.sampled_from(["publish", "delete"]), frozen=st.booleans(), written=st.booleans())
def test_a_draft_alone_is_published_once_written_or_deleted(writer, act, frozen, written):
    with transaction.atomic():
        version = published() if frozen else _draft(True)
        if not written:
            version = version if frozen else version.document.new_draft()
        url = api_path(f"documents:document-versions-{'publish' if act == 'publish' else 'detail'}", version.pk)

        response = (writer.post if act == "publish" else writer.delete)(url, headers=versioned(version))

        refused = frozen or (act == "publish" and not written)
        assert response.status_code == (400 if refused else {"publish": 200, "delete": 204}[act])
        if act == "publish" and not refused:
            version.refresh_from_db()
            assert version.status == Status.PUBLISHED
        transaction.set_rollback(True)


@given(frozen=st.booleans())
def test_a_text_goes_with_its_draft_alone(writer, frozen):
    with transaction.atomic():
        text = (published() if frozen else _draft(True)).texts.get()

        response = writer.delete(api_path("documents:document-texts-detail", text.pk), headers=versioned(text))

        assert response.status_code == (400 if frozen else 204)
        transaction.set_rollback(True)


# Whatever the upload claims to be: what the bytes are decides.
@given(
    format=st.sampled_from(["PNG", "JPEG", "TIFF", "BMP"]),
    claimed=st.sampled_from(["image/png", "image/svg+xml", "text/plain"]),
    limit=st.sampled_from([10, 10**6]),
)
def test_an_upload_is_an_image_a_browser_shows_under_the_limit_or_refused(writer, format, claimed, limit):
    with transaction.atomic():
        attachment_serializer.MAXIMUM_SIZE, before = limit, attachment_serializer.MAXIMUM_SIZE
        try:
            upload = SimpleUploadedFile("x.png", _image(format), content_type=claimed)
            response = writer.post(api_path("documents:attachments-list"), {"file": upload})
        finally:
            attachment_serializer.MAXIMUM_SIZE = before

        assert response.status_code == (201 if format in ("PNG", "JPEG") and limit > 10 else 400)
        if response.status_code == 201:
            assert response.json()["content_type"] == f"image/{format.lower()}"
        transaction.set_rollback(True)


@given(
    kind=st.sampled_from(["md", "txt", "json", "pdf", ""]) | st.text(max_size=6),
    language=st.sampled_from(["en", "tr", "xx"]),
    number=st.sampled_from([1, 2]),
)
def test_a_published_version_downloads_as_one_of_its_kinds_or_is_not_found(client, kind, language, number):
    with transaction.atomic():
        published(text="Kept.")

        response = client.get(
            api_path("documents:documents-download", "terms-of-service", number),
            {"as": kind.replace("\x00", ""), "language": language},
        )

        expected = 200 if kind in ("md", "txt", "json") and number == 1 else 404
        assert response.status_code == expected
        transaction.set_rollback(True)


@given(wanted=st.sampled_from(["en", "tr"]), written=st.sampled_from(["en", "tr"]))
def test_a_document_is_read_and_agreed_to_in_a_language_it_has_or_not_at_all(
    client, a_second_language, wanted, written
):
    with transaction.atomic():
        published(language=written)
        person = User.objects.create_user(email="reader@example.test", username="reader", language=wanted)

        response = client.get(api_path("documents:documents-detail", "terms-of-service"), {"language": wanted})
        accept_documents_in_force(person)

        # The project's default is English: a text in Turkish alone is no one else's to fall back to.
        readable = written == wanted or written == "en"
        assert response.status_code == (200 if readable else 404)
        assert person.acceptances.count() == int(readable)
        transaction.set_rollback(True)


@given(shown_by=st.sampled_from(["draft", "published"]), reader=st.sampled_from(["anyone", "staff"]))
def test_an_image_is_seen_by_anyone_once_published_and_by_staff_before(client, shown_by, reader):
    with transaction.atomic():
        attachment = Attachment.objects.create(
            file="attachments/b8/seen.png", content_type="image/png", size=3, sha256="b8" * 32
        )
        version = Document.objects.create(key="terms-of-service").new_draft()
        image = {"type": "image", "attrs": {"src": None, "attachment": str(attachment.pk)}}
        version.texts.create(language="en", body={"format": "tiptap", "doc": {"type": "doc", "content": [image]}})
        if shown_by == "published":
            version.publish()
        if reader == "staff":
            client.force_login(User.objects.create_user(email="staff@example.test", username="staff", is_staff=True))

        response = client.get(api_path("documents:attachments-detail", attachment.pk))

        assert response.status_code == (200 if shown_by == "published" or reader == "staff" else 404)
        client.logout()
        transaction.set_rollback(True)


def test_the_sweep_runs_at_a_days_age(monkeypatch):
    swept = []
    monkeypatch.setattr(tasks, "sweep_unused_attachments", swept.append)

    tasks.sweep_attachments()

    assert swept == [timedelta(days=1)]
