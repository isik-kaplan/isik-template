"""Anyone reads the version of a document in force, and downloads any published one."""

from datetime import timedelta

import pytest
from django.utils import timezone
from isik.django.apps.documents.versioning import SEMVER

from apps.common.links import api_path
from apps.documents.models.document import Document
from apps.documents.tests.conftest import published


def _current(key):
    return api_path("documents:documents-detail", key)


def _version(key, label):
    return api_path("documents:documents-version", key, label)


def _download(key, label):
    return api_path("documents:documents-download", key, label)


@pytest.mark.django_db
def test_anyone_reads_the_version_in_force_as_markdown(client):
    version = published(text="Be kind.")

    response = client.get(_current("terms-of-service"))

    assert response.status_code == 200
    body = response.json()
    assert (body["key"], body["label"], body["language"]) == ("terms-of-service", version.label, "en")
    assert body["requires_reacceptance"] is True
    assert body["markdown"].strip() == "Be kind."
    assert body["effective_at"] is None
    assert body["published_at"] is not None


@pytest.mark.django_db
def test_a_version_published_ahead_of_its_date_is_not_in_force_yet(client):
    published(text="Now.")
    published(text="Later.", effective_at=timezone.now() + timedelta(days=7))

    assert client.get(_current("terms-of-service")).json()["markdown"].strip() == "Now."
    assert Document.objects.get(key="terms-of-service").current_version().label == "1"


@pytest.mark.django_db
def test_a_version_whose_date_has_come_is_in_force(client):
    published(text="Old.")
    published(text="New.", effective_at=timezone.now() - timedelta(minutes=1))

    body = client.get(_current("terms-of-service")).json()
    assert body["label"] == "2"
    assert body["effective_at"] is not None


@pytest.mark.django_db
@pytest.mark.parametrize("key", ["privacy-policy", "no-such-document"])
def test_a_document_with_nothing_published_is_not_found(client, key):
    Document.objects.get_or_create(key="privacy-policy")[0].new_draft()

    assert client.get(_current(key)).status_code == 404


@pytest.mark.django_db
def test_a_version_with_no_text_in_any_language_it_can_fall_back_to_is_not_found(client, a_second_language):
    published(language="tr")

    assert client.get(_current("terms-of-service"), {"language": "en"}).status_code == 404
    assert client.get(_current("terms-of-service"), {"language": "tr"}).json()["language"] == "tr"


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("kind", "media_type", "content"),
    [
        ("md", "text/markdown; charset=utf-8", "Keep this."),
        ("txt", "text/plain; charset=utf-8", "Keep this."),
        ("json", "application/json; charset=utf-8", '{\n  "doc": {\n    "type": "doc",'),
    ],
)
def test_a_published_version_downloads_as_a_file_named_for_it(client, kind, media_type, content):
    published(text="Keep this.")

    response = client.get(_download("terms-of-service", "1"), {"as": kind})

    assert response.status_code == 200
    assert response["Content-Type"] == media_type
    assert response["Content-Disposition"] == f'attachment; filename="terms-of-service-v1-en.{kind}"'
    assert content in response.content.decode()


@pytest.mark.django_db
def test_a_download_is_markdown_unless_asked_otherwise(client):
    published(text="Keep this.")

    assert client.get(_download("terms-of-service", "1"))["Content-Type"] == "text/markdown; charset=utf-8"


@pytest.mark.django_db
def test_a_download_as_anything_else_is_not_found(client):
    published()

    assert client.get(_download("terms-of-service", "1"), {"as": "pdf"}).status_code == 404


@pytest.mark.django_db
@pytest.mark.parametrize(("key", "label"), [("terms-of-service", "2"), ("privacy-policy", "1")])
def test_a_draft_or_missing_version_downloads_nothing(client, key, label):
    published().new_draft()

    assert client.get(_download(key, label)).status_code == 404


@pytest.mark.django_db
def test_anyone_reads_a_published_version_by_its_label_whether_or_not_it_is_in_force(client):
    published(text="Old.")
    published(text="New.")
    published(text="Later.", effective_at=timezone.now() + timedelta(days=7))

    for label, text in (("1", "Old."), ("2", "New."), ("3", "Later.")):
        body = client.get(_version("terms-of-service", label)).json()
        assert (body["key"], body["label"], body["language"]) == ("terms-of-service", label, "en")
        assert body["markdown"].strip() == text


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("key", "label"), [("terms-of-service", "2"), ("terms-of-service", "3"), ("privacy-policy", "1")]
)
def test_a_draft_or_missing_version_reads_as_not_found(client, key, label):
    published().new_draft()

    assert client.get(_version(key, label)).status_code == 404


@pytest.mark.django_db
def test_a_version_reads_in_the_language_asked_for_and_is_not_found_without_one(client, a_second_language):
    published(text="Nazik olun.", language="tr")

    assert client.get(_version("terms-of-service", "1"), {"language": "tr"}).json()["markdown"].strip() == "Nazik olun."
    assert client.get(_version("terms-of-service", "1"), {"language": "en"}).status_code == 404


@pytest.mark.django_db
def test_a_document_labelled_by_hand_is_in_force_at_its_highest_label_read_and_downloaded_by_it(client, monkeypatch):
    monkeypatch.setattr(Document, "versioning", SEMVER)
    published(label="1.9.0", text="Nine.")
    published(label="1.10.0", text="Ten.", requires_reacceptance=False)

    body = client.get(_current("terms-of-service")).json()
    download = client.get(_download("terms-of-service", "1.10.0"))

    assert (body["label"], body["requires_reacceptance"], body["markdown"].strip()) == ("1.10.0", False, "Ten.")
    assert client.get(_version("terms-of-service", "1.9.0")).json()["markdown"].strip() == "Nine."
    assert download["Content-Disposition"] == 'attachment; filename="terms-of-service-v1.10.0-en.md"'
