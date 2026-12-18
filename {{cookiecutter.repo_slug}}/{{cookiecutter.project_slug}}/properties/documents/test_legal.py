"""Whatever the permission's holders send the legal documents' API, it is saved as asked or refused with a 400."""

import io
from datetime import timedelta

import pytest
from django.contrib.auth.models import Permission as PermissionRow
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import override_settings
from django.utils import timezone
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.documents.choices import Status
from PIL import Image

from apps.attachments.libraries import {% if cookiecutter.legal_documents != "none" %}LEGAL{% else %}SHARED{% endif %} as MAIN
from apps.common.links import api_path
from apps.documents.acceptances import accept_documents_in_force
from apps.documents.attachments_check import legal_documents_have_their_images
from apps.documents.declarations import legal_document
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
    # The images a text shows are uploaded under the attachments' own permission.
    for permission in (Permission.DOCUMENTS_MANAGE_LEGAL, Permission.ATTACHMENTS_MANAGE_ATTACHMENT):
        person.user_permissions.add(PermissionRow.objects.get(codename=permission))
    client.force_login(person)
    return client


def _draft(published_first):
    """A draft version, after a published one or as the document's first."""
    if published_first:
        return published().new_draft()
    return Document.objects.get_or_create(key="terms-of-service")[0].new_draft()


# Markdown the schema can't hold, pinned: a link definition alone is one draw in many.
@example(given_as="markdown", markdown="[x]: https://example.test/", frozen=False)
# Both at once on a draft, pinned: the only draw that reaches the refusal past the frozen check.
@example(given_as="both", markdown="# Terms", frozen=False)
# Neither on a draft, pinned: the refusal for a text with nothing in it.
@example(given_as="neither", markdown="", frozen=False)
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
            data["from_version"] = "1" if source == "existing" else "9"
        if effective_in is not None:
            data["effective_at"] = (timezone.now() + timedelta(days=effective_in)).isoformat()

        response = writer.post(VERSIONS, data, content_type="application/json")

        assert response.status_code == (400 if source == "missing" else 201)
        if source != "missing":
            assert response.json()["label"] == "2"
            assert len(response.json()["texts"]) == (1 if source == "existing" else 0)
        transaction.set_rollback(True)


@example(document="terms-of-service")
@example(document="no-such-document")
@given(document=st.from_regex(r"[a-z][a-z0-9-]{0,30}", fullmatch=True))
def test_a_draft_is_started_of_a_declared_document_alone(writer, document):
    with transaction.atomic():
        response = writer.post(VERSIONS, {"document": document}, content_type="application/json")

        assert response.status_code == (201 if legal_document(document) else 400)
        transaction.set_rollback(True)


@example(label="2")
@example(label="1")
@given(label=st.text(max_size=70))
def test_a_draft_labelled_by_hand_is_saved_as_given_or_refused(writer, label):
    with transaction.atomic():
        published()

        data = {"document": "terms-of-service", "label": label}
        response = writer.post(VERSIONS, data, content_type="application/json")

        assert response.status_code in (201, 400)
        if response.status_code == 201:
            assert response.json()["label"] == label.strip()
            assert Document.objects.get(key="terms-of-service").version_scheme().sort_key(label.strip()) > 1
        transaction.set_rollback(True)


# A new label on a draft of its own document, pinned: the one draw refused for its label alone.
@example(frozen=False, document="terms-of-service", note="", label="changed")
@given(
    frozen=st.booleans(),
    document=st.sampled_from(["terms-of-service", "privacy-policy"]),
    note=st.text(max_size=20),
    label=st.sampled_from(["unsent", "kept", "changed"]),
)
def test_a_versions_change_reaches_a_draft_of_its_own_document_alone(writer, frozen, document, note, label):
    with transaction.atomic():
        version = published() if frozen else _draft(True)
        data = {"document": document, "note": note.replace("\x00", "")}
        if label != "unsent":
            data["label"] = version.label if label == "kept" else "7"

        response = writer.patch(
            api_path("documents:document-versions-detail", version.pk),
            data,
            content_type="application/json",
            headers=versioned(version),
        )

        changes = not frozen and document == "terms-of-service" and label != "changed"
        assert response.status_code == (200 if changes else 400)
        version.refresh_from_db()
        assert version.label == ("1" if frozen else "2")
        transaction.set_rollback(True)


# The document named or not, pinned: an unnamed one is the refusal, a rowless one still says its scheme.
@example(document="", steps=[])
@example(document="privacy-policy", steps=[])
@example(document="terms-of-service", steps=[1, 3])
@given(
    document=st.sampled_from(["terms-of-service", "privacy-policy", ""]),
    steps=st.lists(st.integers(min_value=1, max_value=3), max_size=3),
)
def test_the_next_label_is_the_one_an_unlabelled_draft_then_takes(writer, document, steps):
    with transaction.atomic():
        terms = Document.objects.get_or_create(key="terms-of-service")[0]
        highest = 0
        # Hand labels with gaps between them: the next one follows the highest, not the count.
        for step in steps:
            highest += step
            terms.new_draft(label=str(highest))

        response = writer.get(api_path("documents:document-versions-next-label"), {"document": document})

        if not document:
            assert response.status_code == 400
        else:
            assert response.status_code == 200
            assert response.json()["document"] == document
            drafted = writer.post(VERSIONS, {"document": document}, content_type="application/json")
            assert drafted.status_code == 201
            assert drafted.json()["label"] == response.json()["next_label"]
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


@given(
    kind=st.sampled_from(["md", "txt", "json", "pdf", ""]) | st.text(max_size=6),
    language=st.sampled_from(["en", "tr", "xx"]),
    label=st.sampled_from(["1", "2", "1.0"]),
)
def test_a_published_version_downloads_as_one_of_its_kinds_or_is_not_found(client, kind, language, label):
    with transaction.atomic():
        published(text="Kept.")

        response = client.get(
            api_path("documents:documents-download", "terms-of-service", label),
            {"as": kind.replace("\x00", ""), "language": language},
        )

        expected = 200 if kind in ("md", "txt", "json") and label == "1" else 404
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


@given(shown_by=st.sampled_from(["draft", "published"]), reader=st.sampled_from(["anyone", "staff", "writer"]))
def test_an_image_is_seen_by_anyone_once_published_and_by_staff_before(writer, shown_by, reader):
    with transaction.atomic():
        # One client across the examples, and the last one may have left it signed out.
        writer.force_login(User.objects.get(username="writer"))
        upload = SimpleUploadedFile("seen.png", _image("PNG"), content_type="image/png")
        attachment = writer.post(
            api_path("attachments:attachments-list"),
            {"file": upload, "libraries": [MAIN.key], "field": "documents.DocumentText.body"},
        ).json()["id"]
        version = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
        image = {"type": "image", "attrs": {"src": None, "attachment": attachment}}
        version.texts.create(language="en", body={"format": "tiptap", "doc": {"type": "doc", "content": [image]}})
        if shown_by == "published":
            version.publish()
        if reader != "writer":
            writer.logout()
        if reader == "staff":
            writer.force_login(User.objects.create_user(email="staff@example.test", username="staff", is_staff=True))

        response = writer.get(api_path("attachments:attachments-file", attachment))

        # Staff read every version, drafts too, and change none.
        assert response.status_code == (200 if shown_by == "published" or reader != "anyone" else 404)
        writer.logout()
        transaction.set_rollback(True)


@given(legal=st.booleans(), attachments=st.booleans())
def test_legal_documents_refuse_to_start_only_without_their_images(legal, attachments):
    with override_settings(LEGAL_DOCUMENTS_ENABLED=legal, ATTACHMENTS_ENABLED=attachments):
        refused = [error.id for error in legal_documents_have_their_images(None)]

    assert refused == (["documents.E001"] if legal and not attachments else [])
