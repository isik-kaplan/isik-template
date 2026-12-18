"""The legal documents signing up agrees to, declared in code: what exists is decided here, what each says in the
admin. A document added to `LegalDocuments` gets its row after the next migrate, a page at /docs/legal/<slug>, a
link in every footer and a place in the admin. One taken out loses its page and keeps its versions and who agreed
to them."""

from dataclasses import dataclass

from django.utils.functional import Promise
from django.utils.translation import gettext_lazy as _


@dataclass(frozen=True)
class LegalDocument:
    slug: str
    title: str | Promise
    # Whether its page also lists what the site keeps in a browser; the privacy policy's does.
    discloses_storage: bool = False


class LegalDocuments:
    """Every legal document, in the order the pages, the footer and signup show them."""

{%- if cookiecutter.legal_documents in ("terms-and-privacy", "terms") %}

    TERMS_OF_SERVICE = LegalDocument("terms-of-service", _("Terms of Service"))
{%- endif %}
{%- if cookiecutter.legal_documents in ("terms-and-privacy", "privacy") %}

    PRIVACY_POLICY = LegalDocument("privacy-policy", _("Privacy Policy"), discloses_storage=True)
{%- endif %}
{%- if cookiecutter.legal_documents == "none" %}

    # None yet. One reads:
    #     TERMS_OF_SERVICE = LegalDocument("terms-of-service", _("Terms of Service"))
    # and needs LEGAL_DOCUMENTS_ENABLED on in settings.py.
{%- endif %}


def legal_documents():
    """The declared documents, in order. Read at each call, so a test can declare others."""
    return [value for value in vars(LegalDocuments).values() if isinstance(value, LegalDocument)]


def legal_document(slug):
    """The declared document of that slug, or None for one never declared or since taken out."""
    return next((document for document in legal_documents() if document.slug == slug), None)


def write_after_migrating(**kwargs):
    """A row for each declared document, so the admin lists it before anything is written. Legal, as rows are
    unless said otherwise."""
    from apps.documents.models.document import Document

    for document in legal_documents():
        Document.objects.get_or_create(key=document.slug)
