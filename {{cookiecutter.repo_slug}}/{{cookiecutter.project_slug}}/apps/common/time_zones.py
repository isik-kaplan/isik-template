from datetime import UTC
from urllib.parse import unquote
from zoneinfo import ZoneInfo

from asgiref.local import Local
from django.utils import timezone
from django.utils.formats import date_format


TIME_ZONE_HEADER = "X-Time-Zone"

_reading = Local()


def zone_named(name):
    """The time zone a device calls `name`, or None."""
    try:
        return ZoneInfo(name or "")
    # A name it can't find is a KeyError, a malformed one a ValueError, and a folder's an OSError.
    except (KeyError, ValueError, OSError):
        return None


def said_by(request):
    """What the request calls its device's time zone, or an empty string."""
    # The website sends its cookie's value as it stands, percent-encoded.
    return unquote(request.headers.get(TIME_ZONE_HEADER, ""))


def read_in(zone):
    """Whose days the rest of this request means, by their time zone; None for the server's."""
    _reading.zone = zone


def reader_zone():
    """The time zone whoever is asking reads times in, or the server's."""
    return getattr(_reading, "zone", None) or timezone.get_current_timezone()


def written_in(name, at):
    """The time `at` in the zone called `name`, or in UTC where there is none, as the active language writes it. The
    zone is named: a mail may be read elsewhere."""
    zone = zone_named(name)
    said = zone.key.replace("_", " ") if zone else "UTC"
    return f"{date_format(at.astimezone(zone or UTC), 'DATETIME_FORMAT')} {said}"
