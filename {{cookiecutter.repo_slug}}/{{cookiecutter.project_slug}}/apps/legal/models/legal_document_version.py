from django.db import models
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events
from isik.django.apps.documents import bases


# Its history says who published a version, and when.
@track_events()
class LegalDocumentVersion(bases.AbstractDocumentVersion):
    effective_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text=_("When it comes into force; empty for as soon as it's published."),
        db_comment="When this version comes into force; null for as soon as it is published.",
        verbose_name=_("effective at"),
    )

    class Meta(bases.AbstractDocumentVersion.Meta):
        db_table = "legal_legal_document_version"
        verbose_name = _("legal document version")
        verbose_name_plural = _("legal document versions")
