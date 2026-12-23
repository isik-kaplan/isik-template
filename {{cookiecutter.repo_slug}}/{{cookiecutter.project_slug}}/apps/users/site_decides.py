"""Each setting the environment may hand to the admin's site settings by saying `site`: what the site settings say
then, else what the environment says. Read per request, so a change in the admin needs no restart."""

import datetime

from django.conf import settings

from apps.users.models.site_settings import SiteSettings


SITE = "site"


def _site():
    return SiteSettings.cached()


def mfa_required():
    """MFA__REQUIRED: off, superusers, staff, everyone or a dotted path."""
    return _site().mfa_required if settings.MFA_REQUIRED == SITE else settings.MFA_REQUIRED


def mfa_required_from():
    """MFA__REQUIRED_FROM as a date, or None for at once."""
    if settings.MFA_REQUIRED == SITE:
        return _site().mfa_required_from
    value = settings.MFA_REQUIRED_FROM
    return datetime.date.fromisoformat(value) if value else None


def mfa_pause_tokens():
    return _site().mfa_pause_tokens if settings.MFA_REQUIRED == SITE else settings.MFA_PAUSE_TOKENS


def self_deletion():
    return _site().self_deletion if settings.ACCOUNT_SELF_DELETION == SITE else settings.ACCOUNT_SELF_DELETION


def deletion_after():
    """How long a person has to change their mind about deleting their account."""
    if settings.ACCOUNT_SELF_DELETION == SITE:
        return datetime.timedelta(days=_site().deletion_after_days)
    return datetime.timedelta(days=settings.ACCOUNT_DELETION_AFTER_DAYS)


def app_session_days():
    """ACCOUNTS__APP_SESSION_DAYS: days the mobile app stays signed in unused, 0 for until they sign out."""
    return _site().app_session_days if settings.ACCOUNT_APP_SESSION_DAYS == SITE else settings.ACCOUNT_APP_SESSION_DAYS


def offered_languages():
    """LANGUAGES__OFFERED: the codes people may see and pick, in the catalog's order. Under site, none chosen yet is
    every one, and a code this build no longer ships drops out."""
    if settings.OFFERED_LANGUAGES != SITE:
        return settings.OFFERED_LANGUAGES
    chosen = _site().offered_languages
    return [code for code, _ in settings.LANGUAGES if chosen is None or code in chosen]


def oauth_provider_mode():
    """OAUTH_PROVIDER__MODE: off, approval or auto."""
    return _site().oauth_provider_mode if settings.OAUTH_PROVIDER_MODE == SITE else settings.OAUTH_PROVIDER_MODE


def fixed():
    """What the environment fixes, by site setting field: its value there, or None where the admin decides."""
    mfa = settings.MFA_REQUIRED != SITE
    deletion = settings.ACCOUNT_SELF_DELETION != SITE
    return {
        "mfa_required": settings.MFA_REQUIRED if mfa else None,
        "mfa_required_from": settings.MFA_REQUIRED_FROM if mfa else None,
        "mfa_pause_tokens": settings.MFA_PAUSE_TOKENS if mfa else None,
        "self_deletion": settings.ACCOUNT_SELF_DELETION if deletion else None,
        "deletion_after_days": settings.ACCOUNT_DELETION_AFTER_DAYS if deletion else None,
        "oauth_provider_mode": settings.OAUTH_PROVIDER_MODE if settings.OAUTH_PROVIDER_MODE != SITE else None,
        "app_session_days": None if settings.ACCOUNT_APP_SESSION_DAYS == SITE else settings.ACCOUNT_APP_SESSION_DAYS,
        "offered_languages": None if settings.OFFERED_LANGUAGES == SITE else settings.OFFERED_LANGUAGES,
    }
