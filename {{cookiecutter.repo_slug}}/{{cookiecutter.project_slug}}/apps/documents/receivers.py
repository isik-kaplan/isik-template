from django.apps import apps
from django.db.models.signals import post_migrate

from apps.documents.declarations import write_after_migrating


# After this app's migrations alone, and once however often the module is imported.
post_migrate.connect(
    write_after_migrating, sender=apps.get_app_config("documents"), dispatch_uid="documents_write_declared"
)
