"""What a document's text names - the company, its contact, the version and its date - frozen as it's published."""

import pytest
from django.conf import settings

from apps.common.links import api_path
from apps.documents.models.document import Document
from apps.documents.models.document_text import DocumentText


# Two braces spelled apart: the project template would read a literal pair as its own.
OPEN = "{" * 2


def _naming(*names, text="Agreed with "):
    """A document whose one paragraph is `text` and then each variable named."""
    content = [{"type": "text", "text": text}, *({"type": "variable", "attrs": {"name": name}} for name in names)]
    return {"format": "tiptap", "doc": {"type": "doc", "content": [{"type": "paragraph", "content": content}]}}


def _draft(*names):
    version = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
    version.texts.create(language="en", body=_naming(*names))
    return version


def _values(text):
    return {each["name"]: each for each in text._meta.get_field("body").variable_values(text)}


@pytest.mark.django_db
def test_a_draft_names_live_values_and_freezes_nothing():
    text = _draft("company", "version").texts.get()

    values = _values(text)

    assert values["company"]["value"] == settings.PROJECT_NAME
    assert values["version"]["value"] == text.version.label
    assert values["version"]["source"] == "version.label"
    assert {each["frozen_at"] for each in values.values()} == {None}
    assert text.body_variables is None


@pytest.mark.django_db
def test_publishing_freezes_every_value_once_and_never_again():
    version = _draft("company", "version", "in_force_from")
    version.publish()
    text = DocumentText.objects.get(version=version)

    frozen = text.body_variables
    assert set(frozen["values"]) == {"company", "contact_email", "version", "in_force_from", "document_link"}
    assert frozen["values"]["version"] == version.label
    document = version.document
    assert frozen["values"]["document_link"] == f"{settings.FRONTEND_ORIGIN}/docs/{document.kind}/{document.key}"
    assert {each["frozen_at"] for each in _values(text).values()} == {frozen["frozen_at"]}

    # What the row says later no longer reaches what was frozen.
    text.version.label = "99"
    assert _values(text)["version"]["value"] == version.label


@pytest.mark.django_db
def test_a_new_draft_freezes_its_own_values_not_the_last_versions():
    first = _draft("version")
    first.publish()

    second = first.new_draft()
    copy = second.texts.get()
    assert copy.body_variables is None
    second.publish()

    copy.refresh_from_db()
    assert copy.body_variables["values"]["version"] == second.label


@pytest.mark.django_db
def test_the_public_page_and_downloads_show_the_frozen_values(client):
    version = _draft("company", "version")
    version.publish()

    page = client.get(api_path("documents:documents-detail", "terms-of-service")).json()
    markdown = client.get(api_path("documents:documents-download", "terms-of-service", version.label)).content.decode()
    as_json = client.get(
        api_path("documents:documents-download", "terms-of-service", version.label), {"as": "json"}
    ).json()

    shown = f"Agreed with {settings.PROJECT_NAME}{version.label}"
    assert page["markdown"].strip() == shown
    assert markdown.strip() == shown
    node = as_json["doc"]["content"][0]["content"][1]
    assert node["attrs"] == {"name": "company", "value": settings.PROJECT_NAME, "source": None}


@pytest.mark.django_db
def test_a_text_naming_what_its_field_does_not_declare_is_refused(client, writer):
    version = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()

    response = client.post(
        api_path("documents:document-texts-list"),
        {"version": str(version.pk), "language": "en", "body": _naming("nope")},
        content_type="application/json",
    )

    assert response.status_code == 400
    assert "variable" in response.content.decode()


@pytest.mark.django_db
def test_markdown_names_a_declared_variable_and_leaves_any_other_as_text(client, writer):
    version = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()

    response = client.post(
        api_path("documents:document-texts-list"),
        {"version": str(version.pk), "language": "en", "markdown": f"By {OPEN}company}}}}, not {OPEN}nope}}}}."},
        content_type="application/json",
    )

    assert response.status_code == 201, response.content
    body = response.json()
    nodes = body["body"]["doc"]["content"][0]["content"]
    assert {"type": "variable", "attrs": {"name": "company"}} in [
        {"type": node["type"], "attrs": {"name": node["attrs"]["name"]}} for node in nodes if node["type"] == "variable"
    ]
    assert [each["name"] for each in body["variables"]] == [
        "company",
        "contact_email",
        "version",
        "in_force_from",
        "document_link",
    ]
