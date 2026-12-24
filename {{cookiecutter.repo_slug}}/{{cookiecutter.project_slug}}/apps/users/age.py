"""The youngest somebody may be for an account (ACCOUNTS__MINIMUM_AGE, or the site settings'), and who still owes the
answer. A birth date is judged and dropped: an account keeps the day of the check and the age it was checked against."""

import datetime
from dataclasses import dataclass
from functools import reduce
from operator import or_
from zoneinfo import ZoneInfo

from django.db.models import Q
from django.db.models.functions import TruncDate
from django.db.models.signals import pre_save
from django.dispatch import receiver
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.users.models.user import User
from apps.users.site_decides import minimum_age, store_age_check


# Nobody is older; a year typed wrong is.
OLDEST = 120
# Where a day begins last: with no time zone given, a birthday counts once it has come everywhere.
LAST_ZONE = datetime.timezone(datetime.timedelta(hours=-12))

MISSING = (_("Enter your date of birth."), "required")
NOT_A_BIRTH_DATE = (_("That isn't a date of birth. Check the day, the month and the year."), "not_a_birth_date")
TOO_YOUNG = (_("You are not old enough for an account here."), "too_young")


def asks_the_store():
    """The store's word is only ever about an age, so with none set there is nothing to ask it."""
    return bool(minimum_age()) and store_age_check()


def years_between(start, end):
    """Birthdays had by `end`. One of 29 February comes on 1 March in a year without it."""
    return end.year - start.year - ((end.month, end.day) < (start.month, start.day))


def their_today(time_zone):
    """The date where they are, by their device's time zone."""
    try:
        zone = ZoneInfo(time_zone or "")
    # A name it can't find is a KeyError, a malformed one a ValueError, and a folder's an OSError.
    except (KeyError, ValueError, OSError):
        zone = LAST_ZONE
    return timezone.now().astimezone(zone).date()


def refusal(birth_date, limit, time_zone):
    """Why "YYYY-MM-DD" doesn't give them an account under `limit`, as (message, code), or None."""
    if not birth_date:
        return MISSING
    try:
        born = datetime.date.fromisoformat(birth_date)
    except ValueError:
        return NOT_A_BIRTH_DATE
    today = their_today(time_zone)
    if born > today or years_between(born, today) > OLDEST:
        return NOT_A_BIRTH_DATE
    return TOO_YOUNG if years_between(born, today) < limit else None


def remember_checked(user, limit):
    """On the instance: whoever calls saves it."""
    user.age_checked_on, user.age_checked_against, user.age_asked_from = timezone.localdate(), limit, None


def is_exempt(user):
    """Staff and superusers are never asked, nor deleted by any of this: a year typed wrong could cost a project its
    only admin."""
    return user.is_staff or user.is_superuser


@receiver(pre_save, sender=User)
def ask_an_account_made_without_an_answer(sender, instance, raw=False, **kwargs):
    """However it was made: by staff, by a command, by a way in this project adds."""
    unasked = instance._state.adding and not raw and instance.age_checked_on is None and not is_exempt(instance)
    if unasked and minimum_age():
        instance.age_asked_from = timezone.localdate()


def _old_enough_by_now(user, limit, today):
    """The years since the check count too: 13 or more three years ago is 16 or more."""
    if user.age_checked_on is None:
        return False
    return user.age_checked_against + years_between(user.age_checked_on, today) >= limit


@dataclass(frozen=True)
class AgeRequirement:
    required: bool
    # Only while the day is still ahead; None once it applies.
    required_from: datetime.date | None


NOTHING_ASKED = AgeRequirement(required=False, required_from=None)


def requirement(user, today=None):
    limit = minimum_age()
    if not limit or user.age_asked_from is None or is_exempt(user):
        return NOTHING_ASKED
    today = timezone.localdate() if today is None else today
    if _old_enough_by_now(user, limit, today):
        return NOTHING_ASKED
    return AgeRequirement(required=True, required_from=user.age_asked_from if user.age_asked_from > today else None)


def unanswered(user):
    """What the gate refuses on: asked by now, and no answer."""
    asked = requirement(user)
    return asked.required and asked.required_from is None


def _years_before(day, years):
    try:
        return day.replace(year=day.year - years)
    except ValueError:
        return day.replace(year=day.year - years, day=28)


def without_an_answer(limit, today):
    """Everybody but staff whose account doesn't show they are `limit`: never asked, or asked for less too short a time
    ago."""
    checked = [
        Q(age_checked_against=against, age_checked_on__lte=_years_before(today, limit - against))
        for against in range(limit)
    ]
    people = User.objects.filter(is_active=True, is_staff=False, is_superuser=False)
    return people.exclude(reduce(or_, checked, Q(age_checked_against__gte=limit)))


def existing_people(limit, today):
    """Those staff may ask, or stop asking: an account made without an answer is always asked."""
    return without_an_answer(limit, today).filter(
        Q(age_asked_from__isnull=True) | Q(age_asked_from__gt=TruncDate("created_at"))
    )
