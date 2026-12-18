from importlib import import_module

from django.apps import AppConfig


class DocumentsConfig(AppConfig):
    name = "apps.documents"

    def ready(self):
        # Registers the system check on LEGAL_DOCUMENTS__ENABLED and ATTACHMENTS__ENABLED.
        import_module("apps.documents.attachments_check")
        # Writes each declared document's row after migrating.
        import_module("apps.documents.receivers")
