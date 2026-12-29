from datetime import UTC
from zoneinfo import ZoneInfo

from django.utils.formats import date_format


def zone_named(name):
    """The time zone a device calls `name`, or None."""
    try:
        return ZoneInfo(name or "")
    # A name it can't find is a KeyError, a malformed one a ValueError, and a folder's an OSError.
    except (KeyError, ValueError, OSError):
        return None


def written_in(name, at):
    """The time `at` in the zone called `name`, or in UTC where there is none, as the active language writes it. The
    zone is named: a mail may be read elsewhere."""
    zone = zone_named(name)
    said = zone.key.replace("_", " ") if zone else "UTC"
    return f"{date_format(at.astimezone(zone or UTC), 'DATETIME_FORMAT')} {said}"
