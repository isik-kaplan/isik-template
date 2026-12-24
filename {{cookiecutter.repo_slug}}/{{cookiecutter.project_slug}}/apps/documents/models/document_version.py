from urllib.parse import quote

from django.conf import settings
from django.db import models, transaction
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events
from isik.django.apps.documents import bases


# Its history says who published a version, and when.
@track_events()
class DocumentVersion(bases.AbstractDocumentVersion):
    effective_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text=_("When it comes into force; empty for as soon as it's published."),
        db_comment="When this version comes into force; null for as soon as it is published.",
        verbose_name=_("effective at"),
    )

    class Meta(bases.AbstractDocumentVersion.Meta):
        db_table = "legal_document_version"
        verbose_name = _("document version")
        verbose_name_plural = _("document versions")

    @property
    def page(self):
        """Where anybody reads this very version on the website, whichever is in force."""
        # The v is the web app's: app/docs/legal/[doc]/[version] serves v3, or latest, and nothing else.
        document = f"{settings.FRONTEND_ORIGIN}/docs/{self.document.kind}/{self.document.key}"
        return f"{document}/v{quote(self.label, safe='')}"

    def publish(self):
        """Everybody is mailed about it from then on, a batch at a time (apps.documents.tasks)."""
        from apps.documents.models.version_mailing import VersionMailing

        with transaction.atomic():
            super().publish()
            VersionMailing.objects.create(version=self)
