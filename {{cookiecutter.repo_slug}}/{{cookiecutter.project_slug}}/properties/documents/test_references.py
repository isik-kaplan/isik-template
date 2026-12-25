"""Whatever documents a text names, and however often: it freezes what was in force, and links nowhere else."""

import pytest
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import transaction
from django.test import override_settings
from hypothesis import example, given
from hypothesis import strategies as st
from isik.django.apps.references.uses import uses_of

from apps.documents.declarations import legal_documents
from apps.documents.models.document import Document
from apps.documents.models.document_text import DocumentText
from apps.documents.references import DocumentReference
from apps.documents.tests.conftest import published
from apps.references.tasks import repair_reference_uses


pytestmark = pytest.mark.django_db

SHOWS = ["latest", "published", "version"]


def _named(pk, show):
    return {"type": "reference", "attrs": {"kind": "document", "id": str(pk), "show": show, "text": "made up"}}


# Each number of versions before and after publishing, pinned: with none before, nothing can freeze.
@example(before=0, after=1, shows=["published"])
@example(before=0, after=0, shows=["latest"])
@example(before=2, after=1, shows=SHOWS)
@given(
    before=st.integers(min_value=0, max_value=2),
    after=st.integers(min_value=0, max_value=2),
    shows=st.lists(st.sampled_from(SHOWS), min_size=1, max_size=4),
)
def test_a_published_text_keeps_what_was_in_force_and_its_latest_link_moves_on(before, after, shows):
    with transaction.atomic():
        named, _created = Document.objects.get_or_create(key="privacy-policy")
        labels = [published(key=named.key).label for _ in range(before)]
        draft = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
        paragraph = {"type": "paragraph", "content": [_named(named.pk, show) for show in shows]}
        draft.texts.create(language="en", body={"format": "tiptap", "doc": {"type": "doc", "content": [paragraph]}})

        if not labels and set(shows) != {"latest"}:
            with pytest.raises(ValidationError), transaction.atomic():
                draft.publish()
        else:
            draft.publish()
            for _ in range(after):
                published(key=named.key)
            text = DocumentText.objects.get(version=draft)
            seen = text._meta.get_field("body").resolved_references(text)
            page = f"{settings.FRONTEND_ORIGIN}/docs/legal/{named.key}"
            for each in seen:
                assert each["href"] == (page if each["show"] == "latest" else f"{page}/v{labels[-1]}")
                assert each["text"] == (labels[-1] if each["show"] == "version" else named.title)
        transaction.set_rollback(True)


@given(enabled=st.booleans(), key=st.sampled_from(["terms-of-service", "privacy-policy", "no-longer-declared"]))
@example(enabled=False, key="terms-of-service")
@example(enabled=True, key="no-longer-declared")
def test_only_a_declared_document_is_found_and_only_while_they_are_on(enabled, key):
    with transaction.atomic(), override_settings(LEGAL_DOCUMENTS_ENABLED=enabled):
        document, _created = Document.objects.get_or_create(key=key)
        found = DocumentReference().queryset(None).filter(pk=document.pk).exists()

        assert found == (enabled and key in {each.slug for each in legal_documents()})
        transaction.set_rollback(True)


@given(data=st.data(), loud=st.booleans())
def test_any_part_of_a_title_or_a_key_finds_its_document(data, loud):
    with transaction.atomic():
        # Read here: a project may declare none, and the tests' own are there only while they run.
        document = data.draw(st.sampled_from(legal_documents()))
        row, _created = Document.objects.get_or_create(key=document.slug)
        whole = data.draw(st.sampled_from([str(document.title), document.slug]))
        start = data.draw(st.integers(min_value=0, max_value=len(whole) - 1))
        part = whole[start : data.draw(st.integers(min_value=start + 1, max_value=len(whole)))]

        found = DocumentReference().matching(Document.objects.all(), part.upper() if loud else part)

        assert row in found
        assert not DocumentReference().matching(Document.objects.all(), f"{part}\N{SNOWMAN}").exists()
        transaction.set_rollback(True)


@example(before=False, after=True)
@example(before=True, after=False)
@given(before=st.booleans(), after=st.booleans())
def test_a_text_changed_past_its_save_has_its_uses_repaired(before, after):
    with transaction.atomic():
        named, _created = Document.objects.get_or_create(key="privacy-policy")
        draft = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()

        def body(naming):
            content = [_named(named.pk, "latest")] if naming else []
            return {"format": "tiptap", "doc": {"type": "doc", "content": [{"type": "paragraph", "content": content}]}}

        text = draft.texts.create(language="en", body=body(before))
        DocumentText.objects.filter(pk=text.pk).update(body=body(after))
        assert uses_of(named).exists() == before

        repair_reference_uses()

        assert uses_of(named).exists() == after
        transaction.set_rollback(True)
