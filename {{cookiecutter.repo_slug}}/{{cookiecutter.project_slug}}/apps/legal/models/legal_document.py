from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from isik.django.apps.documents import bases


class LegalDocument(bases.AbstractDocument):
    """One document signing up agrees to, keyed by its slug in web/src/legal/documents.json."""

    class Meta(bases.AbstractDocument.Meta):
        db_table = "legal_legal_document"
        verbose_name = _("legal document")
        verbose_name_plural = _("legal documents")

    def current_version(self):
        """The published version numbered highest of those already in force: one may be published ahead of its date."""
        in_force = Q(effective_at__isnull=True) | Q(effective_at__lte=timezone.now())
        return self.published_versions().filter(in_force).order_by("-number").first()
