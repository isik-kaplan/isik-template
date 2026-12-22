"""Who must have a second factor: whoever MFA__REQUIRED covers, from MFA__REQUIRED_FROM on (or the site settings',
where MFA__REQUIRED is site), and anybody whose `two_factor_required` is on. A TOTP authenticator or a passkey
counts; recovery codes alone don't."""

import datetime
from dataclasses import dataclass

from allauth.mfa.models import Authenticator
from django.conf import settings
from django.core.checks import Error, register
from django.db.models import Q, QuerySet
from django.utils import timezone
from django.utils.module_loading import import_string
from isik.django.apps.features.resolution import effective

from apps.users.models.user import User
from apps.users.site_decides import SITE, mfa_required, mfa_required_from


FACTORS = (Authenticator.Type.TOTP, Authenticator.Type.WEBAUTHN)

PRESETS = {
    "off": Q(pk__in=[]),
    "superusers": Q(is_superuser=True),
    "staff": Q(is_staff=True) | Q(is_superuser=True),
    "everyone": Q(),
}

POLICY = "policy"
SETTING = "setting"


def rule(name=None):
    """MFA__REQUIRED as a Q over users: a preset, or a dotted path to a Q, to an argless function returning one,
    or to an argless function returning a queryset of users."""
    name = mfa_required() if name is None else name
    if name in PRESETS:
        return PRESETS[name]
    found = import_string(name)
    made = found if isinstance(found, Q) else found()
    if isinstance(made, Q):
        return made
    if isinstance(made, QuerySet) and made.model is User:
        return Q(pk__in=made.values("pk"))
    raise TypeError(f"MFA__REQUIRED's {name} gave {made!r}, which is neither a Q nor a queryset of users.")


def required_from(value=None):
    """MFA__REQUIRED_FROM (or the site settings' day) as a date, or None for at once."""
    if value is None:
        return mfa_required_from()
    return datetime.date.fromisoformat(value) if value else None


@register()
def mfa_settings_are_valid(app_configs, **kwargs):
    """At startup, so a mistyped rule or date stops the deploy rather than every request."""
    errors = []
    # The site settings' choices are all valid, and there may be no table to read yet.
    if settings.MFA_REQUIRED == SITE:
        return errors
    try:
        # Built, not run: a function's queryset is only read once somebody signs in.
        rule(settings.MFA_REQUIRED)
    # Whatever the project's rule raises is the message to show.
    except Exception as error:
        errors.append(
            Error(
                f"MFA__REQUIRED is {settings.MFA_REQUIRED!r}, which gives no rule: {error}",
                hint="Use off, superusers, staff, everyone, or a dotted path to a Q, or to an argless function "
                "returning a Q or a queryset of users.",
                id="users.E101",
            )
        )
    try:
        required_from(settings.MFA_REQUIRED_FROM)
    except ValueError:
        errors.append(
            Error(
                f"MFA__REQUIRED_FROM is {settings.MFA_REQUIRED_FROM!r}, which is not a date.",
                hint="Use YYYY-MM-DD, or leave it empty for now.",
                id="users.E102",
            )
        )
    return errors


def covered(people=None):
    """Everybody MFA__REQUIRED covers, whatever the date: the people the reminders go to."""
    people = User.objects.all() if people is None else people
    if not settings.MFA_ENABLED:
        return people.none()
    return people.filter(rule())


def has_a_second_factor(user):
    return Authenticator.objects.filter(user=user, type__in=FACTORS).exists()


@dataclass(frozen=True)
class Requirement:
    required: bool
    # Only while the day is still ahead; None once it applies.
    required_from: datetime.date | None
    reason: str | None
    has: bool


def _required(user, today):
    """(required, required_from, reason), without asking whether they have a factor."""
    if not settings.MFA_ENABLED:
        return False, None, None
    # Their own setting holds at once: staff forcing it means now.
    if effective(user, "two_factor_required").value:
        return True, None, SETTING
    if not covered(User.objects.filter(pk=user.pk)).exists():
        return False, None, None
    start = required_from()
    today = timezone.localdate() if today is None else today
    return True, (start if start is not None and start > today else None), POLICY


def requirement(user, today=None):
    required, start, reason = _required(user, today)
    return Requirement(required=required, required_from=start, reason=reason, has=has_a_second_factor(user))


def required_now(user, today=None):
    required, start, _reason = _required(user, today)
    return required and start is None


def missing(user, today=None):
    """What the gate refuses on: required now, and nothing to prove it with."""
    return required_now(user, today) and not has_a_second_factor(user)
