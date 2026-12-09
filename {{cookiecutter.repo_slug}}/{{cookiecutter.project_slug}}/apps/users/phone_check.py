from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.checks import Error, Tags, register
from django.db import connection


@register(Tags.database)
def nobody_is_locked_out_by_requiring_a_number(app_configs, databases=None, **kwargs):
    """Switching ACCOUNTS__PHONE__ENABLED on with numbers required turns away every account made while it was off,
    since none has a number: refused, at migrate, until each has one. Collect them with numbers optional first."""
    if not databases or settings.PHONE != "required":
        return []
    users = get_user_model()
    # migrate runs this before it makes any table: a database with no accounts yet locks nobody out.
    if users._meta.db_table not in connection.introspection.table_names():
        return []
    missing = users._default_manager.filter(is_active=True, phone__isnull=True).count()
    if not missing:
        return []
    return [
        Error(
            f"{missing} active account(s) have no phone number, and numbers are required: they could not sign in.",
            hint="Generate with phone optional, or switch ACCOUNTS__PHONE__ENABLED on with numbers optional until "
            "every account has one, then require them.",
            id="users.E001",
        )
    ]
