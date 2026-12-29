from importlib import import_module

from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.users"

    def ready(self):
        # Imported for their side effects (signal receivers, schema extensions); nothing else imports them.
        import_module("apps.users.receivers")
        import_module("apps.users.account_deletion")
        import_module("apps.users.inactive_accounts")
        import_module("apps.users.age")
        import_module("apps.users.refused_addresses")
        import_module("apps.users.last_use")
{%- if cookiecutter.people_export != "excluded" %}
        import_module("apps.users.people_export")
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" %}
        import_module("apps.users.profile_photo")
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        import_module("apps.users.schema")
{%- endif %}
        import_module("apps.users.headless_spec")
        # Lets the mobile app's Android passkeys in: they carry its signing certificate as their origin.
        import_module("apps.users.passkeys").install()
        # Registers the system check on MFA__REQUIRED and MFA__REQUIRED_FROM.
        import_module("apps.users.second_factor_requirement")
        # Enciphers the second factors stored in the clear after a migrate, and registers the check on the key.
        import_module("apps.users.second_factor_secrets")
{%- if cookiecutter.impersonation != "excluded" %}
        import_module("apps.users.impersonation")
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
        # Refuses switching numbers on as required while accounts have none.
        import_module("apps.users.phone_check")
{%- endif %}
