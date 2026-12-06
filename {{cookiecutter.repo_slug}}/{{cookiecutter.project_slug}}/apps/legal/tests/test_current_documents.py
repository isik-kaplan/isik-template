"""Anyone reads the version of a document in force, and downloads any published one."""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.common.links import api_path
from apps.legal.models.legal_document import LegalDocument
from apps.legal.tests.conftest import published


def _current(key):
    return api_path("legal:legal-documents-detail", key)


def _download(key, number):
    return api_path("legal:legal-documents-download", key, number)


@pytest.mark.django_db
def test_anyone_reads_the_version_in_force_as_markdown(client):
    version = published(text="Be kind.")

    response = client.get(_current("terms-of-service"))

    assert response.status_code == 200
    body = response.json()
    assert (body["key"], body["number"], body["language"]) == ("terms-of-service", version.number, "en")
    assert body["markdown"].strip() == "Be kind."
    assert body["effective_at"] is None
    assert body["published_at"] is not None


@pytest.mark.django_db
def test_a_version_published_ahead_of_its_date_is_not_in_force_yet(client):
    published(text="Now.")
    published(text="Later.", effective_at=timezone.now() + timedelta(days=7))

    assert client.get(_current("terms-of-service")).json()["markdown"].strip() == "Now."
    assert LegalDocument.objects.get().current_version().number == 1


@pytest.mark.django_db
def test_a_version_whose_date_has_come_is_in_force(client):
    published(text="Old.")
    published(text="New.", effective_at=timezone.now() - timedelta(minutes=1))

    body = client.get(_current("terms-of-service")).json()
    assert body["number"] == 2
    assert body["effective_at"] is not None


@pytest.mark.django_db
@pytest.mark.parametrize("key", ["privacy-policy", "no-such-document"])
def test_a_document_with_nothing_published_is_not_found(client, key):
    LegalDocument.objects.create(key="privacy-policy").new_draft()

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

    response = client.get(_download("terms-of-service", 1), {"as": kind})

    assert response.status_code == 200
    assert response["Content-Type"] == media_type
    assert response["Content-Disposition"] == f'attachment; filename="terms-of-service-v1-en.{kind}"'
    assert content in response.content.decode()


@pytest.mark.django_db
def test_a_download_is_markdown_unless_asked_otherwise(client):
    published(text="Keep this.")

    assert client.get(_download("terms-of-service", 1))["Content-Type"] == "text/markdown; charset=utf-8"


@pytest.mark.django_db
def test_a_download_as_anything_else_is_not_found(client):
    published()

    assert client.get(_download("terms-of-service", 1), {"as": "pdf"}).status_code == 404


@pytest.mark.django_db
@pytest.mark.parametrize(("key", "number"), [("terms-of-service", 2), ("privacy-policy", 1)])
def test_a_draft_or_missing_version_downloads_nothing(client, key, number):
    published().new_draft()

    assert client.get(_download(key, number)).status_code == 404
