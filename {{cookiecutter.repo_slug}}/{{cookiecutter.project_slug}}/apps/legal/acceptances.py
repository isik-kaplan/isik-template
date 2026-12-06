"""What a new account agrees to by signing up: every document's version in force, in the language it was shown."""

from django.db import transaction
from django.utils import translation

from apps.legal.models.acceptance import Acceptance
from apps.legal.models.legal_document import LegalDocument


def accept_documents_in_force(user):
    """One acceptance per document with a version in force; none while nothing is published."""
    language = user.language or translation.get_language()
    for document in LegalDocument.objects.all():
        version = document.current_version()
        text = version and version.text(language)
        if text is not None:
            # Once: a signup through a provider's form passes through both adapters.
            Acceptance.objects.get_or_create(user=user, text=text)


def accept_once_saved(user):
    """At commit: with phone numbers on, allauth saves the account itself after the adapter. One never saved agrees to
    nothing."""
    transaction.on_commit(lambda: None if user._state.adding else accept_documents_in_force(user))
