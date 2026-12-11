from django.conf import settings
from django.core.checks import Error, register


@register()
def legal_documents_have_their_images(app_configs, **kwargs):
    """Legal documents' text shows uploaded images, served by the attachments app: with it off, a published
    document would show broken images, so the pair is refused rather than half-served."""
    if not settings.LEGAL_DOCUMENTS_ENABLED or settings.ATTACHMENTS_ENABLED:
        return []
    return [
        Error(
            "LEGAL_DOCUMENTS__ENABLED is on and ATTACHMENTS__ENABLED is off, so the documents' images would not be "
            "served.",
            hint="Turn ATTACHMENTS__ENABLED on, or LEGAL_DOCUMENTS__ENABLED off.",
            id="documents.E001",
        )
    ]
