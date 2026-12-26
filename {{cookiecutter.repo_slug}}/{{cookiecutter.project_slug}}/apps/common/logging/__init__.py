from apps.common.logging.emit import ambient, audit, log
from apps.common.logging.events import (
    ACCOUNT_DELETED,
    ACCOUNT_DELETED_BY_STAFF,
    ACCOUNT_DELETED_FOR_INACTIVITY,
    ACCOUNT_DELETION_CANCELLED,
    ACCOUNT_DELETION_REQUESTED,
    ACCOUNT_MAIL_UNRECORDED,
    AGE_ASKED_OF_PEOPLE,
    AGE_DEMANDED,
{%- if cookiecutter.data_export != "excluded" %}
    DATA_EXPORT_DOWNLOADED,
    DATA_EXPORT_REQUESTED,
    DATA_EXPORT_REQUESTED_BY_STAFF,
{%- endif %}
    DECLARED,
    EMAIL_CHANGED,
    EMAIL_CONFIRMED,
    EXPIRED_TOKENS_CLEARED,
    INACTIVE_ACCOUNTS_SWEPT,
    LOGIN_FAILED,
    LOGIN_POLICY_SWEPT,
    LOGIN_REFUSED_BY_POLICY,
    LOGIN_SUCCEEDED,
    LOGOUT_SUCCEEDED,
    MFA_DISABLED,
    MFA_ENABLED,
    MFA_RESET,
{%- if cookiecutter.legal_documents != "excluded" %}
    NEW_LEGAL_VERSION_MAILED,
{%- endif %}
    ONE_OFF_NOTICE_SENT,
    PASSKEY_ADDED,
    PASSKEY_REMOVED,
    PASSWORD_CHANGED,
    PASSWORD_RESET,
    PERMISSION_REFUSED,
{%- if cookiecutter.profile_photo != "excluded" %}
    PROFILE_PHOTO_REMOVED,
{%- endif %}
    REAUTHENTICATION_DEMANDED,
    REAUTHENTICATION_PROVED,
    REAUTHENTICATION_SPENT,
    RECOVERY_CODES_REGENERATED,
    REQUEST,
    SECOND_FACTOR_DEMANDED,
    SECOND_FACTOR_REMINDED,
    SENTRY_REPORT_DROPPED,
    SIGNUP_COMPLETED,
{%- if cookiecutter.phone != "excluded" %}
    SMS_FAILED,
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    STORE_EVENT_RETRIED,
{%- endif %}
    TOO_YOUNG_TURNED_AWAY,
    UNVERIFIED_ACCOUNTS_REMOVED,
    Event,
    declare,
)


__all__ = [
    "ACCOUNT_DELETED",
    "ACCOUNT_DELETED_BY_STAFF",
    "ACCOUNT_DELETED_FOR_INACTIVITY",
    "ACCOUNT_DELETION_CANCELLED",
    "ACCOUNT_DELETION_REQUESTED",
    "ACCOUNT_MAIL_UNRECORDED",
    "AGE_ASKED_OF_PEOPLE",
    "AGE_DEMANDED",
{%- if cookiecutter.data_export != "excluded" %}
    "DATA_EXPORT_DOWNLOADED",
    "DATA_EXPORT_REQUESTED",
    "DATA_EXPORT_REQUESTED_BY_STAFF",
{%- endif %}
    "DECLARED",
    "EMAIL_CHANGED",
    "EMAIL_CONFIRMED",
    "EXPIRED_TOKENS_CLEARED",
    "INACTIVE_ACCOUNTS_SWEPT",
    "LOGIN_FAILED",
    "LOGIN_POLICY_SWEPT",
    "LOGIN_REFUSED_BY_POLICY",
    "LOGIN_SUCCEEDED",
    "LOGOUT_SUCCEEDED",
    "MFA_DISABLED",
    "MFA_ENABLED",
    "MFA_RESET",
{%- if cookiecutter.legal_documents != "excluded" %}
    "NEW_LEGAL_VERSION_MAILED",
{%- endif %}
    "ONE_OFF_NOTICE_SENT",
    "PASSKEY_ADDED",
    "PASSKEY_REMOVED",
    "PASSWORD_CHANGED",
    "PASSWORD_RESET",
    "PERMISSION_REFUSED",
{%- if cookiecutter.profile_photo != "excluded" %}
    "PROFILE_PHOTO_REMOVED",
{%- endif %}
    "REAUTHENTICATION_DEMANDED",
    "REAUTHENTICATION_PROVED",
    "REAUTHENTICATION_SPENT",
    "RECOVERY_CODES_REGENERATED",
    "REQUEST",
    "SECOND_FACTOR_DEMANDED",
    "SECOND_FACTOR_REMINDED",
    "SENTRY_REPORT_DROPPED",
    "SIGNUP_COMPLETED",
{%- if cookiecutter.phone != "excluded" %}
    "SMS_FAILED",
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    "STORE_EVENT_RETRIED",
{%- endif %}
    "TOO_YOUNG_TURNED_AWAY",
    "UNVERIFIED_ACCOUNTS_REMOVED",
    "Event",
    "ambient",
    "audit",
    "declare",
    "log",
]
