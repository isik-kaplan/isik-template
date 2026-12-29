from django import template
from django.utils.dateparse import parse_datetime

from apps.common.time_zones import written_in


register = template.Library()


@register.filter
def until(data):
    """The time a notice's `until` is, where its reader was when it was raised."""
    # A notice from before its zone was kept has none.
    return written_in(data.get("time_zone"), parse_datetime(data["until"]))
