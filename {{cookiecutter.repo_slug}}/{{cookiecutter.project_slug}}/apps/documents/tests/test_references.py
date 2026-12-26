"""One legal document named in another's text: found, shown and frozen."""

import json

import pytest
from django.conf import settings
from django.db import connection
from django.test.utils import CaptureQueriesContext
from isik.django.apps.common.db.richtext import references as referencing
from isik.django.apps.common.db.richtext.typed import Typed

from apps.common.links import api_path
from apps.documents import declarations
from apps.documents.declarations import LegalDocument
from apps.documents.models.document import Document
from apps.documents.models.document_text import DocumentText
from apps.documents.references import DocumentReference
from apps.documents.tests.conftest import published, tiptap


pytestmark = pytest.mark.django_db

FIELD = "documents.DocumentText.body"
TITLE = "Privacy Policy"


@pytest.fixture
def privacy():
    return Document.objects.get_or_create(key="privacy-policy")[0]


def _naming(document, *shows):
    """A body naming `document` each way of `shows`, its texts as an editor might make them up."""
    named = [
        {"type": "reference", "attrs": {"kind": "document", "id": str(document.pk), "show": show, "text": "made up"}}
        for show in shows
    ]
    content = [{"type": "text", "text": "See "}, *named]
    return {"format": "tiptap", "doc": {"type": "doc", "content": [{"type": "paragraph", "content": content}]}}


def _terms(document, *shows):
    version = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
    version.texts.create(language="en", body=_naming(document, *shows))
    return version


def _seen(version):
    text = DocumentText.objects.get(version=version)
    return {each["show"]: each for each in text._meta.get_field("body").resolved_references(text)}


def _page(document, label=None):
    page = f"{settings.FRONTEND_ORIGIN}/docs/legal/{document.key}"
    return f"{page}/v{label}" if label else page


def test_the_picker_offers_the_documents_and_each_way_to_show_one(client, looking, privacy):
    (kind,) = client.get(api_path("references:references-list"), {"field": FIELD}).json()

    assert (kind["kind"], kind["mentions"]) == ("document", [{"opens": "@", "closes": None}])
    assert [show["key"] for show in kind["shows"]] == ["latest", "published", "version"]


def _typed(client, texts):
    address = f"{api_path('references:references-typed')}?field={FIELD}"
    return client.post(address, {"texts": texts}, content_type="application/json")


def test_a_text_typed_whole_names_a_document_once_its_kind_says_how(client, looking, privacy, monkeypatch):
    Document.objects.create(key="privacy-old")
    texts = ["DOC-privacy-policy", "DOC-privacy-old", "DOC-nothing", "privacy-policy"]
    assert _typed(client, texts).json() == {"matches": []}

    monkeypatch.setattr(DocumentReference, "typed", Typed(r"DOC-([a-z\-]+)", field="key"))

    # The old one is no declared document, so nobody finds it, and the answer doesn't say it is there.
    assert _typed(client, texts).json() == {
        "matches": [
            {
                "text": "DOC-privacy-policy",
                "kind": "document",
                "id": str(privacy.pk),
                "show": "latest",
                "shown": {"text": TITLE, "href": _page(privacy)},
            }
        ]
    }


def test_a_long_paste_is_asked_about_in_parts(client, looking):
    assert _typed(client, [f"DOC-{number}" for number in range(100)]).status_code == 200
    assert _typed(client, [f"DOC-{number}" for number in range(101)]).status_code == 400


def test_a_search_finds_a_declared_document_alone(client, looking, privacy):
    Document.objects.create(key="privacy-old")

    (group,) = client.get(api_path("references:references-search"), {"field": FIELD, "q": "privacy"}).json()["groups"]

    assert [(each["id"], each["text"]) for each in group["results"]] == [(str(privacy.pk), TITLE)]


def test_nobody_signed_out_searches(client, privacy):
    assert client.get(api_path("references:references-list"), {"field": FIELD}).status_code in (401, 403)


def test_nothing_is_found_while_legal_documents_are_off(alice, privacy, settings):
    settings.LEGAL_DOCUMENTS_ENABLED = False

    assert not DocumentReference().queryset(alice).exists()


def test_the_latest_stays_live_and_the_rest_freeze_on_publishing(privacy):
    first = published(key="privacy-policy")
    terms = _terms(privacy, "latest", "published", "version")
    terms.publish()

    second = published(key="privacy-policy")
    seen = _seen(terms)

    assert second.label != first.label
    assert (seen["latest"]["text"], seen["latest"]["href"]) == (TITLE, _page(privacy))
    assert (seen["published"]["text"], seen["published"]["href"]) == (TITLE, _page(privacy, first.label))
    assert (seen["version"]["text"], seen["version"]["href"]) == (first.label, _page(privacy, first.label))


def test_a_draft_follows_the_version_in_force(privacy):
    published(key="privacy-policy")
    terms = _terms(privacy, "version")
    second = published(key="privacy-policy")

    assert _seen(terms)["version"]["text"] == second.label


def test_publishing_needs_a_version_to_freeze(client, writer, privacy):
    terms = _terms(privacy, "published")

    response = client.post(api_path("documents:document-versions-publish", terms.pk), headers={"If-Match": "*"})

    assert response.status_code == 400, response.content
    terms.refresh_from_db()
    assert terms.status == "draft"


def test_saving_writes_the_document_s_own_text_and_says_where_it_links(client, writer, privacy):
    version = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
    asked = {"version": str(version.pk), "language": "en", "body": _naming(privacy, "latest")}

    saved = client.post(api_path("documents:document-texts-list"), asked, "application/json")

    assert saved.status_code == 201, saved.content
    node = saved.json()["body"]["doc"]["content"][0]["content"][1]
    assert node["attrs"]["text"] == TITLE
    assert [(each["text"], each["href"]) for each in saved.json()["references"]] == [(TITLE, _page(privacy))]


@pytest.mark.parametrize("given", ["body", "markdown"])
def test_naming_a_document_nobody_declared_is_refused(client, writer, given):
    undeclared = Document.objects.create(key="privacy-old")
    version = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
    asked = {"body": _naming(undeclared, "latest"), "markdown": f"See [it](ref:document/{undeclared.pk}#latest)"}

    refused = client.post(
        api_path("documents:document-texts-list"),
        {"version": str(version.pk), "language": "en", given: asked[given]},
        "application/json",
    )

    assert refused.status_code == 400
    assert refused.json()[given][0]["code"] == "reference_not_found"


def test_the_public_page_and_every_download_show_it(client, privacy):
    first = published(key="privacy-policy")
    terms = _terms(privacy, "latest", "version")
    terms.publish()

    page = client.get(api_path("documents:documents-detail", "terms-of-service")).json()["markdown"]
    download = api_path("documents:documents-download", "terms-of-service", terms.label)
    markdown, text, raw = (client.get(download, {"as": kind}).content.decode() for kind in ("md", "txt", "json"))

    for shown in (page, markdown):
        assert f"[{TITLE}]({_page(privacy)})" in shown
        assert f"]({_page(privacy, first.label)})" in shown
    assert TITLE in text and "made up" not in text
    nodes = json.loads(raw)["doc"]["content"][0]["content"][1:]
    assert [node["attrs"]["text"] for node in nodes] == [TITLE, first.label]


def test_the_page_and_every_download_show_each_reader_what_they_may_see(client, signed_in, privacy, monkeypatch):
    monkeypatch.setattr(DocumentReference, "hidden_text", "Something private")
    monkeypatch.setattr(DocumentReference, "visible_to", lambda _self, reader, _target: reader == signed_in)
    terms = _terms(privacy, "latest")
    terms.publish()
    download = api_path("documents:documents-download", "terms-of-service", terms.label)

    def shown():
        page = client.get(api_path("documents:documents-detail", "terms-of-service")).json()["markdown"]
        return [page, *(client.get(download, {"as": kind}).content.decode() for kind in ("md", "txt", "json"))]

    assert [(TITLE in each, "Something private" in each) for each in shown()] == [(True, False)] * 4
    client.logout()
    assert [(TITLE in each, "Something private" in each) for each in shown()] == [(False, True)] * 4


def test_a_document_no_longer_declared_reads_as_its_key(privacy):
    old = Document(key="privacy-old")

    assert old.title == "privacy-old"
    assert referencing.references["document"].text(privacy) == TITLE


def test_a_search_finds_a_document_by_its_title(client, looking, privacy):
    """The title is no column: "acy pol" is in the title, with a space where the key has a dash."""
    found = client.get(api_path("references:references-search"), {"field": FIELD, "q": "ACY POL"}).json()["groups"]
    nothing = client.get(api_path("references:references-search"), {"field": FIELD, "q": "refund"}).json()["groups"]

    assert [each["text"] for each in found[0]["results"]] == [TITLE]
    assert not [each for group in nothing for each in group["results"]]


def test_a_document_says_which_texts_name_it(client, looking, privacy):
    version = privacy.new_draft()
    older = _terms(privacy, "latest", "version")
    newer = _terms(privacy, "latest")
    for language in ("fr", "de"):
        newer.texts.create(language=language, body=_naming(privacy, "latest"))
    address = api_path("documents:document-versions-named-in", version.pk)

    named = client.get(address)

    assert named.status_code == 200, named.content
    assert named.json() == [
        {"version": str(each.pk), "title": "Terms of Service", "label": each.label, "language": lang, "status": "draft"}
        for each, lang in ((newer, "de"), (newer, "en"), (newer, "fr"), (older, "en"))
    ]
    newer.delete()
    assert [each["version"] for each in client.get(address).json()] == [str(older.pk)]
    assert client.get(api_path("documents:document-versions-named-in", older.pk)).json() == []


def test_more_texts_naming_it_take_no_more_queries(client, looking, privacy):
    address = api_path("documents:document-versions-named-in", privacy.new_draft().pk)
    counts = []
    for _ in range(3):
        _terms(privacy, "latest")
        with CaptureQueriesContext(connection) as asked:
            client.get(address)
        counts.append(len(asked))

    # The first read may fill caches, content types say.
    assert counts[1] == counts[2]


@pytest.mark.parametrize("show", ["latest", "published", "version"])
def test_a_text_naming_more_documents_takes_no_more_queries(signed_in, monkeypatch, show):
    slugs = [f"document-{number}" for number in range(4)]
    declared = {slug: LegalDocument(slug, slug) for slug in slugs}
    monkeypatch.setattr(declarations, "LegalDocuments", type("Many", (), declared))
    rows = [published(key=slug).document for slug in slugs]
    draft = rows[0].new_draft()
    field = DocumentText._meta.get_field("body")
    counts = []
    for some in (rows[:1], rows):
        nodes = [node for row in some for node in _naming(row, show)["doc"]["content"]]
        body = {"format": "tiptap", "doc": {"type": "doc", "content": nodes}}
        text = DocumentText(version=draft, language="en", body=body)
        with CaptureQueriesContext(connection) as asked:
            seen = field.resolved_references(text, signed_in)
        assert [each["href"] is not None for each in seen] == [True] * len(some)
        counts.append(len(asked))

    assert counts[0] == counts[1]


@pytest.mark.parametrize("shows", [(), ("latest",), ("published", "version")])
def test_more_texts_in_the_list_take_no_more_queries(client, looking, privacy, shows):
    published(key="privacy-policy")
    draft = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
    counts = []
    for language in ("en", "de", "fr"):
        draft.texts.create(language=language, body=_naming(privacy, *shows) if shows else tiptap("Nothing named."))
        with CaptureQueriesContext(connection) as asked:
            client.get(api_path("documents:document-texts-list"), {"version": str(draft.pk)})
        counts.append(len(asked))

    # The first read may fill caches, content types say.
    assert counts[1] == counts[2]


def test_a_text_no_longer_naming_it_is_left_out(client, looking, privacy):
    version = privacy.new_draft()
    text = _terms(privacy, "latest").texts.get()
    text.body = {"format": "tiptap", "doc": {"type": "doc", "content": [{"type": "paragraph"}]}}
    text.save()

    assert client.get(api_path("documents:document-versions-named-in", version.pk)).json() == []
