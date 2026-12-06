"""A draft's text per language, given as the editor's document or as Markdown read into one."""

import pytest

from apps.common.links import api_path
from apps.legal.models.legal_document_text import LegalDocumentText
from apps.legal.tests.conftest import published, tiptap
from conftest import versioned


TEXTS = api_path("legal:legal-document-texts-list")


def _detail(text):
    return api_path("legal:legal-document-texts-detail", text.pk)


def _create(client, **data):
    return client.post(TEXTS, data, content_type="application/json")


@pytest.mark.django_db
def test_a_draft_takes_a_text_as_the_editors_document(client, writer):
    draft = published().new_draft()
    draft.texts.all().delete()

    response = _create(client, version=str(draft.pk), language="en", body=tiptap("Fresh."))

    assert response.status_code == 201
    assert draft.texts.get().body == tiptap("Fresh.")


@pytest.mark.django_db
def test_a_draft_takes_a_text_as_markdown(client, writer):
    draft = published().new_draft()
    draft.texts.all().delete()

    response = _create(client, version=str(draft.pk), language="en", markdown="# Terms\n\nBe **kind**.\n")

    assert response.status_code == 201, response.json()
    doc = draft.texts.get().body["doc"]
    assert doc["content"][0] == {
        "type": "heading",
        "attrs": {"level": 1},
        "content": [{"type": "text", "text": "Terms"}],
    }


@pytest.mark.django_db
def test_a_text_is_the_document_or_markdown_never_both_nor_neither(client, writer):
    draft = published().new_draft()
    draft.texts.all().delete()

    both = _create(client, version=str(draft.pk), language="en", body=tiptap("x"), markdown="x")
    neither = _create(client, version=str(draft.pk), language="en")

    assert both.json()["non_field_errors"] == [{"message": "Give the body or Markdown, not both.", "code": "invalid"}]
    assert neither.json()["body"] == [{"message": "Give the body or Markdown.", "code": "invalid"}]


@pytest.mark.django_db
def test_markdown_the_schema_cannot_hold_is_refused_as_the_writers_to_fix(client, writer):
    draft = published().new_draft()
    draft.texts.all().delete()

    response = _create(client, version=str(draft.pk), language="en", markdown="[x]: https://example.test/")

    assert response.status_code == 400
    [error] = response.json()["markdown"]
    assert error["message"].startswith("Not a Tiptap document")


@pytest.mark.django_db
def test_a_document_the_schema_refuses_is_refused(client, writer):
    draft = published().new_draft()
    draft.texts.all().delete()
    struck = tiptap("x")
    struck["doc"]["content"][0]["content"][0]["marks"] = [{"type": "strike"}]

    assert _create(client, version=str(draft.pk), language="en", body=struck).status_code == 400


@pytest.mark.django_db
def test_a_drafts_text_changes_as_a_document_or_as_markdown(client, writer):
    text = published().new_draft().texts.get()

    first = client.patch(
        _detail(text), {"body": tiptap("Edited.")}, content_type="application/json", headers=versioned(text)
    )
    second = client.patch(
        _detail(text), {"markdown": "Again."}, content_type="application/json", headers=versioned(text)
    )

    assert (first.status_code, second.status_code) == (200, 200)
    text.refresh_from_db()
    assert text.body == tiptap("Again.")


@pytest.mark.django_db
def test_a_published_versions_text_takes_no_change(client, writer):
    text = published().texts.get()

    response = client.patch(_detail(text), {"markdown": "x"}, content_type="application/json", headers=versioned(text))

    assert response.status_code == 400
    assert response.json()["non_field_errors"] == [
        {"message": "A published version's texts can't change.", "code": "invalid"}
    ]
    assert _create(client, version=str(text.version.pk), language="en", markdown="x").status_code == 400


@pytest.mark.django_db
def test_a_text_stays_with_its_version(client, writer):
    first = published()
    text = first.new_draft().texts.get()
    other = first.document.new_draft()

    response = client.patch(
        _detail(text), {"version": str(other.pk)}, content_type="application/json", headers=versioned(text)
    )

    assert response.json() == {"version": [{"message": "A text stays with its version.", "code": "invalid"}]}


@pytest.mark.django_db
def test_a_drafts_text_is_deleted_and_a_published_ones_never(client, writer):
    version = published()
    text = version.new_draft().texts.get()
    frozen = version.texts.get()

    assert client.delete(_detail(text), headers=versioned(text)).status_code == 204
    assert client.delete(_detail(frozen), headers=versioned(frozen)).json() == [
        {"message": "A published version's texts can't change.", "code": "invalid"}
    ]
    assert LegalDocumentText.objects.filter(pk=frozen.pk).exists()
