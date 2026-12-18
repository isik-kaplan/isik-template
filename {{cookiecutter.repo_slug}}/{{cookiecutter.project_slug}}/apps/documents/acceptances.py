"""What a new account agrees to by signing up: every legal document's version in force, in the language it was shown."""

from django.conf import settings
from django.db import transaction
from django.utils import translation

from apps.documents.declarations import legal_documents
from apps.documents.models.acceptance import Acceptance
from apps.documents.models.document import Document


def accept_documents_in_force(user):
    """One acceptance per document with a version in force; none while nothing is published, or while the legal
    documents are off."""
    if not settings.LEGAL_DOCUMENTS_ENABLED:
        return
    language = user.language or translation.get_language()
    # Declared documents alone, which are legal ones: one taken out is no longer agreed to.
    declared = [document.slug for document in legal_documents()]
    for document in Document.objects.filter(key__in=declared):
        version = document.current_version()
        text = version and version.text(language)
        if text is not None:
            # Once: a signup through a provider's form passes through both adapters.
            Acceptance.objects.get_or_create(user=user, text=text)


def accept_once_saved(user):
    """At commit: with phone numbers on, allauth saves the account itself after the adapter. One never saved agrees to
    nothing."""
    transaction.on_commit(lambda: None if user._state.adding else accept_documents_in_force(user))
