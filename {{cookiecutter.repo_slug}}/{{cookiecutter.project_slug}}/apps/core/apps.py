from django.apps import AppConfig
from django.conf import settings


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"

    def ready(self):
        from isik.django.apps.notifications.choices import Policy
        from isik.django.drf.spectacular import enum_name_overrides as with_generated_models

        from apps.common.enum_names import enum_name_overrides
        from apps.users.permissions import PERMISSION_NAMES

        # Every field taking permission names shares one enum, whatever the field is called.
        permissions = {"Permissions": [(name, name) for name in PERMISSION_NAMES]}
        # No model field has these as its choices, so nothing else names them.
        policies = {"Policy": Policy.choices}
        # Settings import before the app registry; any later, drf-spectacular has cached them.
        settings.SPECTACULAR_SETTINGS["ENUM_NAME_OVERRIDES"] = with_generated_models(
            {**enum_name_overrides(), **permissions, **policies}
        )
