"""The closed vocabulary of loggable events; `log()` refuses anything not declared here.

Names are dotted `noun.past_verb` and are what saved queries search by, so they outlive module paths.
"""

import logging
import re
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Event:
    """`severity` belongs to the event, not the call site, so every site agrees on it."""

    name: str
    severity: int
    requires: tuple[str, ...] = field(default_factory=tuple)
    # Written through `audit()` and refused by `log()`.
    audited: bool = False
    # Written without who and where, so nobody can be found by it.
    counted: bool = False


# The record attribute holding our fields. Here, not beside `log()`: formatters are built mid-settings
# and must import nothing that reads a setting.
PAYLOAD = "{{ cookiecutter.project_slug }}"

NAME_SHAPE = re.compile(r"[a-z][a-z_]*(\.[a-z][a-z_]*)*")

# What the writer and the formatter put on every line, so a field of the same name would be lost or win.
# Only the writers' names: the context's own keys, such as a schema, are fields an event may override.
RESERVED = frozenset({"ts", "severity", "exception", "message", "event", "code", "note"})

DECLARED: dict[str, Event] = {}


def refuse_reserved(names) -> None:
    taken = sorted(RESERVED.intersection(names))
    if taken:
        raise ValueError(f"{', '.join(taken)} is written on every line, so no field may be called that.")


def declare(
    name: str, severity: int, requires: tuple[str, ...] = (), *, audited: bool = False, counted: bool = False
) -> Event:
    """`log()` accepts only the registered instance, so an `Event(...)` built elsewhere is not loggable."""
    if not NAME_SHAPE.fullmatch(name):
        raise ValueError(f"{name!r} is not a dotted lowercase name like 'permission.refused'.")
    if name in DECLARED:
        raise ValueError(f"{name!r} is declared twice - an event name is how it is searched for.")
    refuse_reserved(requires)
    DECLARED[name] = Event(name=name, severity=severity, requires=tuple(requires), audited=audited, counted=counted)
    return DECLARED[name]


# Written by the request middleware, never by hand.
REQUEST = declare("request", logging.INFO, ("method", "path", "status", "duration_ms"))

# A report to Sentry that couldn't be scrubbed, so it wasn't sent. `error` is what scrubbing it raised.
SENTRY_REPORT_DROPPED = declare("sentry_report.dropped", logging.WARNING, ("error",))

# Not an error: a refusal is the system working.
PERMISSION_REFUSED = declare("permission.refused", logging.INFO, ("permission",))

# `user` is required: the context was opened before login and names whoever the request started as.
LOGIN_SUCCEEDED = declare("login.succeeded", logging.INFO, ("user",))
# Nothing about who was tried: the identifier somebody typed is theirs.
LOGIN_FAILED = declare("login.failed", logging.WARNING)
LOGOUT_SUCCEEDED = declare("logout.succeeded", logging.INFO, ("user",))
SIGNUP_COMPLETED = declare("signup.completed", logging.INFO, ("user",))
EMAIL_CONFIRMED = declare("email.confirmed", logging.INFO, ("user",))
{%- if cookiecutter.phone != "excluded" %}
# Never the number: it's the person's. `error` is the exception's class, which says whose side failed.
SMS_FAILED = declare("sms.failed", logging.WARNING, ("user", "error"))
{%- endif %}

# Audited: each moves control of an account (its password, or where a reset is sent).
PASSWORD_CHANGED = declare("password.changed", logging.WARNING, ("user", "how"), audited=True)
PASSWORD_RESET = declare("password.reset", logging.WARNING, ("user",), audited=True)
EMAIL_CHANGED = declare("email.changed", logging.WARNING, ("user",), audited=True)

# Recovery codes that come and go with a factor get no line of their own; regenerating them does.
MFA_ENABLED = declare("mfa.enabled", logging.WARNING, ("user", "method"), audited=True)
MFA_DISABLED = declare("mfa.disabled", logging.WARNING, ("user", "method"), audited=True)
RECOVERY_CODES_REGENERATED = declare("recovery_codes.regenerated", logging.WARNING, ("user",), audited=True)
PASSKEY_ADDED = declare("passkey.added", logging.WARNING, ("user",), audited=True)
PASSKEY_REMOVED = declare("passkey.removed", logging.WARNING, ("user",), audited=True)
# Staff deleting somebody's factors, so a sign-in protected by one is not anymore.
MFA_RESET = declare("mfa.reset", logging.WARNING, ("user", "staff"), audited=True)
# Somebody who must have a second factor and has none, turned back until they set one up.
SECOND_FACTOR_DEMANDED = declare("second_factor.demanded", logging.INFO, ("user", "path"))
# How many people a second-factor reminder went to, per run.
SECOND_FACTOR_REMINDED = declare("second_factor.reminded", logging.INFO, ("sent",))

# Only the demanded/proved pair says a gate was crossed; spent means the act went ahead.
REAUTHENTICATION_DEMANDED = declare("reauthentication.demanded", logging.INFO, ("user", "act"))
REAUTHENTICATION_PROVED = declare("reauthentication.proved", logging.INFO, ("user", "method"))
REAUTHENTICATION_SPENT = declare("reauthentication.spent", logging.INFO, ("user", "act"))

# Raising the login ladder signs people out, so the sweep is audited. `refused_by_policy` so it never
# reads as `login.failed`'s wrong password.
LOGIN_REFUSED_BY_POLICY = declare("login.refused_by_policy", logging.WARNING, ("user", "policy"))
LOGIN_POLICY_SWEPT = declare("login_policy.swept", logging.WARNING, ("policy", "sessions"), audited=True)

{%- if cookiecutter.impersonation != "excluded" %}
# Support signing in as somebody, and back: audited, since everything between is done in their name.
IMPERSONATION_STARTED = declare("impersonation.started", logging.WARNING, ("user", "impersonator"), audited=True)
IMPERSONATION_STOPPED = declare("impersonation.stopped", logging.WARNING, ("user", "impersonator"), audited=True)
{%- endif %}

# Housekeeping, so a cleanup that stopped running shows up as missing lines, and one that ran shows how much.
EXPIRED_TOKENS_CLEARED = declare("oauth.expired_tokens_cleared", logging.INFO, ("deleted",))
# Audited: these are accounts deleted without anybody asking.
UNVERIFIED_ACCOUNTS_REMOVED = declare("accounts.unverified_removed", logging.INFO, ("removed",), audited=True)
# A person deleting their own account: asked, changed their mind by signing in, or deleted when the time came.
ACCOUNT_DELETION_REQUESTED = declare("accounts.deletion_requested", logging.INFO, ("user", "deletes_at"), audited=True)
ACCOUNT_DELETION_CANCELLED = declare("accounts.deletion_cancelled", logging.INFO, ("user",), audited=True)
ACCOUNT_DELETED = declare("accounts.deleted", logging.INFO, ("user",), audited=True)
# Staff deleting somebody else's account, at once: `accounts.deleted` follows it.
ACCOUNT_DELETED_BY_STAFF = declare("accounts.deleted_by_staff", logging.WARNING, ("user", "staff"), audited=True)
# An account nobody used for the days set: `accounts.deleted` follows it.
ACCOUNT_DELETED_FOR_INACTIVITY = declare(
    "accounts.deleted_for_inactivity", logging.WARNING, ("user", "last_used_on"), audited=True
)
# Somebody too young for an account, turned away or their account deleted: a line to count, and nothing about them.
TOO_YOUNG_TURNED_AWAY = declare("accounts.too_young", logging.INFO, counted=True)
# Turned back until they give their birth date.
AGE_DEMANDED = declare("age.demanded", logging.INFO, ("user", "path"))
# Staff having people with an account asked for their birth date from a day on; null takes it back.
AGE_ASKED_OF_PEOPLE = declare("age.asked_of_people", logging.WARNING, ("staff", "day", "people"), audited=True)
# How many each daily run set about deleting and warning.
INACTIVE_ACCOUNTS_SWEPT = declare("accounts.inactive_swept", logging.INFO, ("deleting", "warning"))
# A mail server refused an address for good. `certain`: it said there is no such address.
EMAIL_REFUSED = declare("email.refused", logging.WARNING, ("reply", "enhanced", "certain"), counted=True)
# `by` is the person, or whoever manages accounts, saying a refused address is right.
EMAIL_TRIED_AGAIN = declare("email.tried_again", logging.INFO, ("user", "by"), audited=True)
EMAIL_DOMAIN_LIST_UNREADABLE = declare("email_domains.unreadable", logging.WARNING, ("list",))
{%- if cookiecutter.profile_photo != "excluded" %}
# Staff taking down somebody else's photo.
PROFILE_PHOTO_REMOVED = declare("profile_photo.removed", logging.WARNING, ("user", "staff"), audited=True)
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
# Everything about a person in one file: who asked for it, and each time it was downloaded.
DATA_EXPORT_REQUESTED = declare("data_export.requested", logging.INFO, ("user",), audited=True)
DATA_EXPORT_REQUESTED_BY_STAFF = declare(
    "data_export.requested_by_staff", logging.WARNING, ("user", "staff"), audited=True
)
DATA_EXPORT_DOWNLOADED = declare("data_export.downloaded", logging.INFO, ("user",), audited=True)
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}

# Staff having a store's event handled again, which may grant or revoke what somebody pays for.
STORE_EVENT_RETRIED = declare("store_event.retried", logging.WARNING, ("store_event", "staff"), audited=True)
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}

# Each batch of people mailed about a new version of a legal document; `finished` with the last.
NEW_LEGAL_VERSION_MAILED = declare(
    "documents.new_version_mailed", logging.INFO, ("document", "label", "people", "finished")
)
{%- endif %}

# Each batch of people a one-off notice was written to; `finished` with the last.
ONE_OFF_NOTICE_SENT = declare("notifications.one_off_sent", logging.INFO, ("notice", "reached", "finished"))

# A mail allauth added since apps/notifications/kinds.py was written: sent, but kept nowhere.
ACCOUNT_MAIL_UNRECORDED = declare("account_mail.unrecorded", logging.WARNING, ("template",))
# A mail server refused it for good, so it isn't tried again.
ACCOUNT_MAIL_REFUSED = declare("account_mail.refused", logging.WARNING, ("template", "error"), counted=True)
