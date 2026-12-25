from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from isik.django.apps.documents import bases
from isik.django.apps.documents.choices import Status

from apps.documents.declarations import legal_document


class Document(bases.AbstractDocument):
    """A document edited in the admin and read by anyone. Its kind decides who writes it and what it is for."""

    class Kind(models.TextChoices):
        # What signing up agrees to, keyed by its slug in apps/documents/declarations.py; writing one takes
        # documents:manage:legal. A kind added later gets a permission of its own.
        LEGAL = "legal", _("Legal")

    kind = models.CharField(
        max_length=20,
        choices=Kind.choices,
        default=Kind.LEGAL,
        help_text=_("What the document is for: legal ones are what signing up agrees to."),
        db_comment="What the document is for; legal ones are what a signup agrees to.",
        verbose_name=_("kind"),
    )

    class Meta(bases.AbstractDocument.Meta):
        db_table = "documents_document"
        verbose_name = _("document")
        verbose_name_plural = _("documents")

    @property
    def title(self):
        """As declared, in the active language; its key once it's no longer declared."""
        declared = legal_document(self.key)
        return str(declared.title) if declared else self.key

    @property
    def page(self):
        """Where anybody reads it on the website, whichever version is in force."""
        return f"{settings.FRONTEND_ORIGIN}/docs/{self.kind}/{self.key}"

    def versions_in_force(self):
        """The published versions whose date has come, lowest label first: one may be published ahead of it."""
        now = timezone.now()
        # Sorted out here, not by the database, so versions fetched for many documents at once are used.
        in_force = [
            version
            for version in self.versions.all()
            if version.status == Status.PUBLISHED and (version.effective_at is None or version.effective_at <= now)
        ]
        scheme = self.version_scheme()
        return sorted(in_force, key=lambda version: scheme.sort_key(version.label))

    def current_version(self):
        """The one labelled highest of those in force."""
        return next(reversed(self.versions_in_force()), None)
