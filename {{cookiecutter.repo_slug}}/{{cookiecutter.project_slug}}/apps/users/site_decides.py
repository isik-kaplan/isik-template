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


def profile_photo():
    """ACCOUNTS__PROFILE_PHOTO: whether people may have a photo."""
    return _site().profile_photo if settings.PROFILE_PHOTO == SITE else settings.PROFILE_PHOTO


def delete_inactive():
    """ACCOUNTS__INACTIVE__DELETE: whether an account nobody uses is deleted."""
    return _site().delete_inactive if settings.DELETE_INACTIVE == SITE else settings.DELETE_INACTIVE


def inactive_after_days():
    """Days without use before it is."""
    return _site().inactive_after_days if settings.DELETE_INACTIVE == SITE else settings.INACTIVE_AFTER_DAYS


def inactive_warning_days():
    """Days before that its person is warned."""
    return _site().inactive_warning_days if settings.DELETE_INACTIVE == SITE else settings.INACTIVE_WARNING_DAYS


def minimum_age():
    """ACCOUNTS__MINIMUM_AGE: the youngest for an account, 0 for anybody."""
    return _site().minimum_age if settings.MINIMUM_AGE == SITE else settings.MINIMUM_AGE


def store_age_check():
    """ACCOUNTS__STORE_AGE_CHECK: whether the app asks its store for an age group."""
    return _site().store_age_check if settings.STORE_AGE_CHECK == SITE else settings.STORE_AGE_CHECK


def refuse_temporary_emails():
    """ACCOUNTS__REFUSE_TEMPORARY_EMAILS: whether an address on a listed domain makes no account."""
    if settings.REFUSE_TEMPORARY_EMAILS == SITE:
        return _site().refuse_temporary_emails
    return settings.REFUSE_TEMPORARY_EMAILS


def data_export():
    """DATA_EXPORT__ENABLED: whether people may export their own data."""
    return _site().data_export if settings.DATA_EXPORT == SITE else settings.DATA_EXPORT


def data_export_every_days():
    """Days before somebody may export it again."""
    return _site().data_export_every_days if settings.DATA_EXPORT == SITE else settings.DATA_EXPORT_EVERY_DAYS


def data_export_keep_days():
    """Days a finished export can be downloaded."""
    return _site().data_export_keep_days if settings.DATA_EXPORT == SITE else settings.DATA_EXPORT_KEEP_DAYS


def people_export():
    """PEOPLE_EXPORT__ENABLED: whether staff who may can export people."""
    return _site().people_export if settings.PEOPLE_EXPORT == SITE else settings.PEOPLE_EXPORT


def offline():
    """OFFLINE__ENABLED: whether people may keep a copy of their own data on their device."""
    return _site().offline if settings.OFFLINE == SITE else settings.OFFLINE


def offline_days():
    """Days a device keeps its copy without coming back."""
    return _site().offline_days if settings.OFFLINE == SITE else settings.OFFLINE_DAYS


def oauth_provider_mode():
    """OAUTH_PROVIDER__MODE: off, approval or auto."""
    return _site().oauth_provider_mode if settings.OAUTH_PROVIDER_MODE == SITE else settings.OAUTH_PROVIDER_MODE


def unclear_bounces():
    """EMAIL__UNCLEAR_BOUNCES: emails refused without a clear reason before our notices skip the address."""
    return _site().unclear_bounces if settings.UNCLEAR_BOUNCES == SITE else settings.UNCLEAR_BOUNCES


def fixed():
    """What the environment fixes, by site setting field: its value there, or None where the admin decides."""
    mfa = settings.MFA_REQUIRED != SITE
    deletion = settings.ACCOUNT_SELF_DELETION != SITE
    inactive = settings.DELETE_INACTIVE != SITE
    export = settings.DATA_EXPORT != SITE
    return {
        "mfa_required": settings.MFA_REQUIRED if mfa else None,
        "mfa_required_from": settings.MFA_REQUIRED_FROM if mfa else None,
        "mfa_pause_tokens": settings.MFA_PAUSE_TOKENS if mfa else None,
        "self_deletion": settings.ACCOUNT_SELF_DELETION if deletion else None,
        "deletion_after_days": settings.ACCOUNT_DELETION_AFTER_DAYS if deletion else None,
        "oauth_provider_mode": settings.OAUTH_PROVIDER_MODE if settings.OAUTH_PROVIDER_MODE != SITE else None,
        "app_session_days": None if settings.ACCOUNT_APP_SESSION_DAYS == SITE else settings.ACCOUNT_APP_SESSION_DAYS,
        "offered_languages": None if settings.OFFERED_LANGUAGES == SITE else settings.OFFERED_LANGUAGES,
        "profile_photo": None if settings.PROFILE_PHOTO == SITE else settings.PROFILE_PHOTO,
        "delete_inactive": settings.DELETE_INACTIVE if inactive else None,
        "inactive_after_days": settings.INACTIVE_AFTER_DAYS if inactive else None,
        "inactive_warning_days": settings.INACTIVE_WARNING_DAYS if inactive else None,
        "minimum_age": None if settings.MINIMUM_AGE == SITE else settings.MINIMUM_AGE,
        "store_age_check": None if settings.STORE_AGE_CHECK == SITE else settings.STORE_AGE_CHECK,
        "refuse_temporary_emails": (
            None if settings.REFUSE_TEMPORARY_EMAILS == SITE else settings.REFUSE_TEMPORARY_EMAILS
        ),
        "unclear_bounces": None if settings.UNCLEAR_BOUNCES == SITE else settings.UNCLEAR_BOUNCES,
        "data_export": settings.DATA_EXPORT if export else None,
        "data_export_every_days": settings.DATA_EXPORT_EVERY_DAYS if export else None,
        "data_export_keep_days": settings.DATA_EXPORT_KEEP_DAYS if export else None,
        "people_export": None if settings.PEOPLE_EXPORT == SITE else settings.PEOPLE_EXPORT,
        "offline": None if settings.OFFLINE == SITE else settings.OFFLINE,
        "offline_days": None if settings.OFFLINE == SITE else settings.OFFLINE_DAYS,
    }
