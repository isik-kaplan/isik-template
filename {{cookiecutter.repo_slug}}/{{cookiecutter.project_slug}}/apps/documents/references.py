from django.conf import settings
from django.db.models import Q, prefetch_related_objects
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db.richtext.references import Link, Reference, Show, referenceable

from apps.documents.declarations import legal_documents
from apps.documents.models.document import Document


def always_the_latest(document):
    return Link(document.title, document.page)


def as_of_publishing(document):
    version = document.current_version()
    return version and Link(document.title, version.page)


def version_number(document):
    version = document.current_version()
    return version and Link(version.label, version.page)


@referenceable("document", label=_("Document"))
class DocumentReference(Reference):
    """A legal document, named in another's text. Anybody may read one, so anybody signed in finds it."""

    model = Document
    # The latest stays live in a published text. The other two freeze with it, so what people agreed to stays put.
    shows = {
        "latest": Show(always_the_latest, label=_("Link to the latest version"), frozen=False),
        "published": Show(as_of_publishing, label=_("Link to the version in force on publishing")),
        "version": Show(version_number, label=_("Version number on publishing")),
    }

    def queryset(self, user):
        if not settings.LEGAL_DOCUMENTS_ENABLED:
            return Document.objects.none()
        return Document.objects.filter(key__in=[document.slug for document in legal_documents()])

    def resolve(self, ids):
        documents = super().resolve(ids)
        # Together, as the shows that freeze each read their document's versions.
        prefetch_related_objects(list(documents.values()), "versions")
        return documents

    def matching(self, rows, q):
        # The title is declared in code, so the database can't search it.
        titled = [document.slug for document in legal_documents() if q.lower() in str(document.title).lower()]
        return rows.filter(Q(key__icontains=q) | Q(key__in=titled))
