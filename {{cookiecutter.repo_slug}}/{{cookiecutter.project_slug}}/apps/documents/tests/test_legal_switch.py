"""LEGAL_DOCUMENTS__ENABLED off: no document is read, written or agreed to; the versions written stay."""

import pytest

from apps.common.links import api_path
from apps.documents.acceptances import accept_documents_in_force
from apps.documents.models.acceptance import Acceptance
from apps.documents.tests.conftest import published
from apps.users.models.user import User


@pytest.mark.django_db
def test_nothing_of_a_document_is_found_while_off(client, writer, legal_documents_off):
    version = published()
    text = version.texts.get()

    paths = [
        api_path("documents:documents-detail", "terms-of-service"),
        api_path("documents:documents-version", "terms-of-service", "1"),
        api_path("documents:document-versions-list"),
        api_path("documents:document-versions-next-label") + "?document=terms-of-service",
        api_path("documents:document-versions-detail", version.pk),
        api_path("documents:document-texts-detail", text.pk),
    ]

    assert [client.get(path).status_code for path in paths] == [404] * len(paths)
    # Kept for when they come back on.
    assert version.texts.exists()


@pytest.mark.django_db
def test_the_same_requests_are_answered_while_on(client, writer):
    version = published()

    assert client.get(api_path("documents:documents-detail", "terms-of-service")).status_code == 200
    assert client.get(api_path("documents:document-versions-detail", version.pk)).status_code == 200


@pytest.mark.django_db
def test_while_on_a_list_answers_in_the_format_its_suffix_names_and_in_no_other(client, writer):
    assert client.get(api_path("documents:document-versions-list", format="json")).status_code == 200
    assert client.get(api_path("documents:document-versions-list", format="xml")).status_code == 404


@pytest.mark.django_db
def test_a_signup_agrees_to_nothing_while_off(legal_documents_off):
    published()
    person = User.objects.create_user(email="new@example.test", username="new")

    accept_documents_in_force(person)

    assert not Acceptance.objects.exists()
