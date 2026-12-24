from django import template
from django.utils.dateparse import parse_datetime
from django.utils.formats import date_format
from django.utils.timezone import localtime


register = template.Library()


@register.filter
def moment(written):
    """A notice's ISO time as the reader's language writes it. The zone is named: nobody told us theirs."""
    at = localtime(parse_datetime(written))
    return f"{date_format(at, 'DATETIME_FORMAT')} {at.tzname()}"
