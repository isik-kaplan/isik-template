"""The legal documents an account still has to agree to, and its answer. Nothing else is refused meanwhile: the web and
the app ask, and an app from before they did goes on working."""

from dataclasses import dataclass

from django.db import transaction
from django.utils.translation import gettext_lazy as _
from isik.django.drf.error_handling import refusal

from apps.documents.declarations import LegalDocument, legal_documents
from apps.documents.models.acceptance import Acceptance
from apps.documents.models.document import Document
from apps.documents.models.document_text import DocumentText
from apps.documents.models.document_version import DocumentVersion


NOT_IN_FORCE_CODE = "not_in_force"
NOT_IN_FORCE_MESSAGE = _("A document changed meanwhile. Read it again before you agree.")


@dataclass(frozen=True)
class StillToAgree:
    """One document: the version in force, as somebody reads it, and what changed since the one they agreed to."""

    document: LegalDocument
    version: DocumentVersion
    text: DocumentText
    changes: list[dict]


def _declared():
    """Each declared document with its versions in force, lowest first; none for one nothing is in force of."""
    rows = {row.key: row for row in Document.objects.filter(key__in=[each.slug for each in legal_documents()])}
    for document in legal_documents():
        versions = rows[document.slug].versions_in_force() if document.slug in rows else []
        if versions:
            yield document, versions


def still_to_agree(user, language):
    """What `user` still has to agree to, always the version in force, read in `language`."""
    agreed_to = set(Acceptance.objects.filter(user=user).values_list("text__version", flat=True))
    waiting = []
    for document, versions in _declared():
        agreed = [index for index, version in enumerate(versions) if version.pk in agreed_to]
        since = versions[agreed[-1] + 1 :] if agreed else versions
        # Any of them, not the latest alone: correcting a spelling must not let everybody off the change before it.
        if not any(version.requires_reacceptance for version in since):
            continue
        current = versions[-1]
        text = current.text(language)
        # Nor does signup ask about one there is nothing to read of, in their language or the project's.
        if text is None:
            continue
        # To somebody who never agreed to any, everything is new: only the latest note says anything.
        told = reversed(since) if agreed else [current]
        changes = [{"label": version.label, "note": version.note.strip()} for version in told if version.note.strip()]
        waiting.append(StillToAgree(document, current, text, changes))
    return waiting


@transaction.atomic
def agree(user, texts):
    """Records that `user` agreed to the texts of those ids: all, or none if one is not of a version in force."""
    in_force = [versions[-1].pk for _document, versions in _declared()]
    read = DocumentText.objects.filter(pk__in=texts, version__in=in_force)
    if len(read) != len(set(texts)):
        raise refusal(NOT_IN_FORCE_MESSAGE, code=NOT_IN_FORCE_CODE)
    for text in read:
        Acceptance.objects.get_or_create(user=user, text=text)
