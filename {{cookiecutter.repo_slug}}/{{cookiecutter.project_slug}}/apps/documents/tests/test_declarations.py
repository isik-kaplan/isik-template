"""The legal documents are declared in code: each gets a row after migrating, the API lists them in order, and one
taken out is neither read, written, nor agreed to, though its versions stay."""

import pytest
from django.apps import apps
from django.db.models.signals import post_migrate
from django.utils import translation
from django.utils.functional import lazy

from apps.common.links import api_path
from apps.documents import declarations
from apps.documents.acceptances import accept_documents_in_force
from apps.documents.declarations import LegalDocument, legal_document, legal_documents, write_after_migrating
from apps.documents.models.acceptance import Acceptance
from apps.documents.models.document import Document
from apps.documents.tests.conftest import published
from apps.users.models.user import User


LIST = api_path("documents:documents-list")
VERSIONS = api_path("documents:document-versions-list")


@pytest.fixture
def terms_alone(monkeypatch):
    """The privacy policy taken out after it was written: only the terms are declared."""

    class TermsAlone:
        TERMS_OF_SERVICE = LegalDocument("terms-of-service", "Terms of Service")
        NOT_A_DOCUMENT = "ignored"

    monkeypatch.setattr(declarations, "LegalDocuments", TermsAlone)


def test_the_declarations_are_read_in_order_and_found_by_slug():
    assert [document.slug for document in legal_documents()] == ["terms-of-service", "privacy-policy"]
    assert legal_document("privacy-policy").discloses_storage is True
    assert legal_document("terms-of-service").discloses_storage is False
    assert legal_document("no-such-document") is None


def test_only_declarations_count(terms_alone):
    assert [document.slug for document in legal_documents()] == ["terms-of-service"]
    assert legal_document("privacy-policy") is None


def test_the_rows_are_written_after_this_app_migrates_alone():
    documents = apps.get_app_config("documents")
    others = apps.get_app_config("users")

    assert write_after_migrating in [receiver for receiver in post_migrate._live_receivers(documents)[0]]
    assert write_after_migrating not in [receiver for receiver in post_migrate._live_receivers(others)[0]]
    # Under its own name, so connecting again never makes a second receiver.
    assert post_migrate.disconnect(sender=documents, dispatch_uid="documents_write_declared")
    post_migrate.connect(write_after_migrating, sender=documents, dispatch_uid="documents_write_declared")


@pytest.mark.django_db
def test_migrating_writes_a_legal_row_for_each_declared_document_once():
    Document.objects.all().delete()

    write_after_migrating()
    write_after_migrating()

    assert sorted(Document.objects.values_list("key", "kind")) == [
        ("privacy-policy", Document.Kind.LEGAL),
        ("terms-of-service", Document.Kind.LEGAL),
    ]


@pytest.mark.django_db
def test_anyone_lists_the_declared_documents_titled_in_the_language_asked_for(client, monkeypatch):
    class Titled:
        # A title read as it is shown, in whichever language is active then.
        TERMS_OF_SERVICE = LegalDocument(
            "terms-of-service", lazy(lambda: f"Terms ({translation.get_language()})", str)()
        )

    monkeypatch.setattr(declarations, "LegalDocuments", Titled)

    response = client.get(LIST, {"language": "tr"})

    assert response.status_code == 200
    assert response.json() == [{"key": "terms-of-service", "title": "Terms (tr)", "discloses_storage": False}]
    # Unasked, the request's own language.
    assert client.get(LIST, HTTP_ACCEPT_LANGUAGE="en").json()[0]["title"] == "Terms (en)"


@pytest.mark.django_db
def test_the_list_is_every_declared_document_in_order_published_or_not(client):
    published(key="privacy-policy")

    assert [(document["key"], document["discloses_storage"]) for document in client.get(LIST).json()] == [
        ("terms-of-service", False),
        ("privacy-policy", True),
    ]


@pytest.mark.django_db
def test_the_list_is_not_found_while_the_documents_are_off(client, settings):
    settings.LEGAL_DOCUMENTS_ENABLED = False

    assert client.get(LIST).status_code == 404


@pytest.mark.django_db
def test_a_document_taken_out_is_not_found_though_its_versions_stay(client, terms_alone):
    version = published(key="privacy-policy")

    assert client.get(api_path("documents:documents-detail", "privacy-policy")).status_code == 404
    assert client.get(api_path("documents:documents-version", "privacy-policy", version.label)).status_code == 404
    assert client.get(api_path("documents:documents-download", "privacy-policy", version.label)).status_code == 404
    assert Document.objects.get(key="privacy-policy").published_versions().get() == version
    assert client.get(api_path("documents:documents-detail", "terms-of-service")).status_code == 404
    published(key="terms-of-service")
    assert client.get(api_path("documents:documents-detail", "terms-of-service")).status_code == 200


@pytest.mark.django_db
def test_a_draft_of_a_document_never_declared_is_refused(client, writer, terms_alone):
    response = client.post(VERSIONS, {"document": "privacy-policy"}, content_type="application/json")

    assert response.status_code == 400
    assert response.json()["document"] == [{"message": "No document of that slug is declared.", "code": "invalid"}]
    assert not Document.objects.get(key="privacy-policy").versions.exists()
    assert client.post(VERSIONS, {"document": "terms-of-service"}, content_type="application/json").status_code == 201


@pytest.mark.django_db
def test_a_signup_agrees_only_to_documents_still_declared(terms_alone):
    published(key="terms-of-service")
    published(key="privacy-policy")
    user = User.objects.create_user(username="ada", email="ada@example.test")

    accept_documents_in_force(user)

    assert list(Acceptance.objects.filter(user=user).values_list("text__version__document__key", flat=True)) == [
        "terms-of-service"
    ]
