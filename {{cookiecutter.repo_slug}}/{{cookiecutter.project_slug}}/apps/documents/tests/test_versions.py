"""Staff read every version; holders of documents:manage:legal draft, publish and delete drafts."""

from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from isik.django.apps.documents.choices import Status
from isik.django.apps.documents.versioning import INTEGER, SEMVER

from apps.common.links import api_path
from apps.documents.models.document import Document
from apps.documents.models.document_version import DocumentVersion
from apps.documents.tests.conftest import published, tiptap
from conftest import versioned


VERSIONS = api_path("documents:document-versions-list")
NEXT_LABEL = api_path("documents:document-versions-next-label")
REFUSED = "Only staff may see this, and changing it takes its own permission."


def _detail(version):
    return api_path("documents:document-versions-detail", version.pk)


def _publish(version):
    return api_path("documents:document-versions-publish", version.pk)


@pytest.mark.django_db
def test_staff_read_every_version_drafts_included_narrowed_by_document(client, looking):
    first = published()
    draft = first.new_draft(note="Next")
    published(key="privacy-policy")

    every = client.get(VERSIONS).json()["results"]
    terms = client.get(VERSIONS, {"document": "terms-of-service"}).json()["results"]

    assert len(every) == 3
    assert [(version["label"], version["status"]) for version in terms] == [("2", "draft"), ("1", "published")]
    assert terms[0]["note"] == "Next" and terms[0]["texts"] == [{"id": str(draft.texts.get().pk), "language": "en"}]


@pytest.mark.django_db
def test_the_list_reads_the_same_few_queries_however_many_versions_it_holds(client, looking):
    for _ in range(2):
        published()
    client.get(VERSIONS)

    with CaptureQueriesContext(connection) as two:
        client.get(VERSIONS)
    for _ in range(3):
        published()
    with CaptureQueriesContext(connection) as five:
        client.get(VERSIONS)

    assert len(five) == len(two)


@pytest.mark.django_db
def test_somebody_who_is_not_staff_reads_none(client, signed_in):
    assert client.get(VERSIONS).status_code == 403


@pytest.mark.django_db
def test_staff_without_the_permission_change_nothing(client, looking):
    response = client.post(VERSIONS, {"document": "terms-of-service"}, content_type="application/json")

    assert response.status_code == 403
    assert response.json()["detail"] == REFUSED


@pytest.mark.django_db
def test_a_new_draft_of_a_document_not_yet_written_starts_empty(client, writer):
    response = client.post(VERSIONS, {"document": "terms-of-service", "note": "First"}, content_type="application/json")

    assert response.status_code == 201
    body = response.json()
    assert (body["label"], body["status"], body["texts"], body["note"]) == ("1", "draft", [], "First")
    assert body["requires_reacceptance"] is True


@pytest.mark.django_db
def test_a_draft_from_a_version_copies_its_texts_and_takes_its_date(client, writer):
    published(text="Old.")
    when = timezone.now() + timedelta(days=30)

    response = client.post(
        VERSIONS,
        {"document": "terms-of-service", "from_version": "1", "effective_at": when.isoformat()},
        content_type="application/json",
    )

    draft = DocumentVersion.objects.get(pk=response.json()["id"])
    assert (draft.label, draft.effective_at, draft.note) == ("2", when, "")
    assert draft.texts.get().body == tiptap("Old.")


@pytest.mark.django_db
def test_a_draft_from_a_version_the_document_does_not_have_is_refused(client, writer):
    published()

    response = client.post(
        VERSIONS, {"document": "terms-of-service", "from_version": "9"}, content_type="application/json"
    )

    assert response.status_code == 400
    assert response.json()["from_version"] == [
        {"message": "The document has no version of that label.", "code": "invalid"}
    ]


@pytest.mark.django_db
def test_a_draft_takes_the_label_it_is_given_and_whether_it_asks_people_again(client, writer):
    published()

    response = client.post(
        VERSIONS,
        {"document": "terms-of-service", "label": "5", "requires_reacceptance": False},
        content_type="application/json",
    )

    assert response.status_code == 201
    assert (response.json()["label"], response.json()["requires_reacceptance"]) == ("5", False)
    draft = DocumentVersion.objects.get(pk=response.json()["id"])
    assert (draft.label, draft.requires_reacceptance) == ("5", False)


@pytest.mark.django_db
@pytest.mark.parametrize(("label", "code"), [("1", "label_not_higher"), ("1.0", "label")])
def test_a_label_not_after_every_other_or_not_of_the_scheme_is_refused(client, writer, label, code):
    published()

    response = client.post(VERSIONS, {"document": "terms-of-service", "label": label}, content_type="application/json")

    assert response.status_code == 400
    assert response.json()["code"] == code
    assert DocumentVersion.objects.count() == 1


@pytest.mark.django_db
def test_a_draft_of_a_document_labelled_by_hand_needs_its_label(client, writer, monkeypatch):
    monkeypatch.setattr(Document, "versioning", SEMVER)

    refused = client.post(VERSIONS, {"document": "terms-of-service"}, content_type="application/json")
    given = client.post(VERSIONS, {"document": "terms-of-service", "label": "1.0.0"}, content_type="application/json")

    assert refused.status_code == 400
    assert refused.json() == {
        "detail": "terms-of-service's versions are labelled by hand - give the draft its label.",
        "code": "label_required",
    }
    assert (given.status_code, given.json()["label"]) == (201, "1.0.0")


@pytest.mark.django_db
def test_a_draft_keeps_its_label(client, writer):
    draft = published().new_draft()

    response = client.patch(_detail(draft), {"label": "7"}, content_type="application/json", headers=versioned(draft))

    assert response.status_code == 400
    assert response.json()["label"] == [{"message": "A version keeps the label it started with.", "code": "invalid"}]


@pytest.mark.django_db
def test_a_draft_changes_whether_it_asks_people_again(client, writer):
    draft = published().new_draft()

    response = client.patch(
        _detail(draft), {"requires_reacceptance": False}, content_type="application/json", headers=versioned(draft)
    )

    assert response.status_code == 200
    draft.refresh_from_db()
    assert draft.requires_reacceptance is False


@pytest.mark.django_db
def test_the_next_label_counts_on_from_the_highest(client, looking):
    assert client.get(NEXT_LABEL, {"document": "terms-of-service"}).json() == {
        "document": "terms-of-service",
        "next_label": "1",
    }
    published().new_draft()

    assert client.get(NEXT_LABEL, {"document": "terms-of-service"}).json()["next_label"] == "3"


@pytest.mark.django_db
def test_the_next_label_is_null_where_labels_are_typed_in(client, looking, monkeypatch):
    monkeypatch.setattr(Document, "versioning", SEMVER)
    published(label="1.0.0")

    assert client.get(NEXT_LABEL, {"document": "terms-of-service"}).json()["next_label"] is None


@pytest.mark.django_db
def test_a_document_with_no_row_yet_still_says_its_own_scheme(client, looking, monkeypatch):
    """A project may label some of its documents otherwise, by their key."""
    monkeypatch.setattr(
        Document, "version_scheme", lambda document: SEMVER if document.key == "house-rules" else INTEGER
    )

    assert client.get(NEXT_LABEL, {"document": "house-rules"}).json() == {"document": "house-rules", "next_label": None}


@pytest.mark.django_db
def test_the_next_label_names_its_document(client, looking):
    response = client.get(NEXT_LABEL)

    assert response.status_code == 400
    assert response.json()["document"] == [{"message": "Name the document.", "code": "invalid"}]


@pytest.mark.django_db
def test_a_draft_takes_a_note_and_a_date(client, writer):
    draft = published().new_draft()

    response = client.patch(
        _detail(draft),
        {"note": "Clearer", "effective_at": None},
        content_type="application/json",
        headers=versioned(draft),
    )

    assert response.status_code == 200
    draft.refresh_from_db()
    assert (draft.note, draft.effective_at) == ("Clearer", None)


@pytest.mark.django_db
def test_a_published_version_takes_no_change(client, writer):
    version = published()

    response = client.patch(
        _detail(version), {"note": "x"}, content_type="application/json", headers=versioned(version)
    )

    assert response.status_code == 400
    assert response.json()["non_field_errors"] == [{"message": "A published version can't change.", "code": "invalid"}]


@pytest.mark.django_db
def test_a_draft_stays_with_its_document(client, writer):
    draft = published().new_draft()

    response = client.patch(
        _detail(draft), {"document": "privacy-policy"}, content_type="application/json", headers=versioned(draft)
    )

    assert response.status_code == 400
    assert response.json()["document"] == [{"message": "A version stays with its document.", "code": "invalid"}]


@pytest.mark.django_db
def test_naming_its_own_document_or_a_source_again_changes_nothing(client, writer):
    draft = published().new_draft()

    response = client.patch(
        _detail(draft),
        {"document": "terms-of-service", "label": "2", "from_version": "1", "note": "Same"},
        content_type="application/json",
        headers=versioned(draft),
    )

    assert response.status_code == 200
    assert response.json()["label"] == "2"


@pytest.mark.django_db
def test_a_draft_is_deleted_with_its_texts(client, writer):
    draft = published().new_draft()

    assert client.delete(_detail(draft), headers=versioned(draft)).status_code == 204
    assert not DocumentVersion.objects.filter(pk=draft.pk).exists()


@pytest.mark.django_db
def test_a_published_version_is_never_deleted(client, writer):
    version = published()

    response = client.delete(_detail(version), headers=versioned(version))

    assert response.status_code == 400
    assert response.json() == [{"message": "A published version can't be deleted.", "code": "invalid"}]


@pytest.mark.django_db
def test_publishing_a_draft_freezes_it(client, writer):
    draft = published().new_draft()

    response = client.post(_publish(draft), headers=versioned(draft))

    assert response.status_code == 200
    assert response.json()["status"] == "published"
    draft.refresh_from_db()
    assert draft.status == Status.PUBLISHED


@pytest.mark.django_db
def test_a_version_is_published_once(client, writer):
    version = published()

    response = client.post(_publish(version), headers=versioned(version))

    assert response.status_code == 400
    assert response.json() == [{"message": "It's published already.", "code": "invalid"}]


@pytest.mark.django_db
def test_a_draft_with_no_text_has_nothing_to_publish(client, writer):
    response = client.post(VERSIONS, {"document": "terms-of-service"}, content_type="application/json")

    draft = DocumentVersion.objects.get(pk=response.json()["id"])

    refused = client.post(_publish(draft), headers=versioned(draft))

    assert refused.status_code == 400
    assert refused.json() == [{"message": "A version with no text has nothing to publish.", "code": "invalid"}]
