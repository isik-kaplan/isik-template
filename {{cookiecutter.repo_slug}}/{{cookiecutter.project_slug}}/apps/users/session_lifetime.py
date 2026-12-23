"""ACCOUNTS__APP_SESSION_DAYS: how long the mobile app stays signed in without being used. Read at startup, so it
imports nothing that needs Django set up."""

from django.core.exceptions import ImproperlyConfigured


SITE = "site"


def app_session_days(value: str) -> int | str:
    """Days unused before the app is signed out, 0 for until the person signs out, or `site` for the admin."""
    value = value.strip().lower()
    if value == SITE:
        return SITE
    if not value.isdigit():
        raise ImproperlyConfigured(
            f"ACCOUNTS__APP_SESSION_DAYS is {value!r}; it is a number of days, 0 for until they sign out, or site"
        )
    return int(value)
