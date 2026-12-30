"""A listing by day, in the reader's own time zone: narrowed to some days, how many rows it has of each sort, and which
days of a month have any."""

from calendar import monthrange
from datetime import date, datetime, time, timedelta

from django.db.models import Count, Q
from django_filters import DateFilter
from rest_framework import serializers

from apps.common.time_zones import reader_zone


def _starts(day):
    return datetime.combine(day, time.min, reader_zone())


def _since(column, day):
    return Q(**{f"{column}__gte": _starts(day)})


def _until(column, day):
    # The calendar's last day has no next to end at.
    return Q() if day == date.max else Q(**{f"{column}__lt": _starts(day + timedelta(days=1))})


class SinceDay(DateFilter):
    def filter(self, qs, value):
        return qs if value is None else qs.filter(_since(self.field_name, value))


class UntilDay(DateFilter):
    def filter(self, qs, value):
        return qs if value is None else qs.filter(_until(self.field_name, value))


def day_filters(column):
    """The two ends of the days asked for, both included; the same day twice is that day alone."""
    return {
        "happened_from": SinceDay(field_name=column, help_text="From this day on, in your own time zone."),
        "happened_until": UntilDay(field_name=column, help_text="Up to and including this day, in your own time zone."),
    }


def counted_by(queryset, column):
    """`{value: rows}`."""
    return dict(queryset.order_by().values_list(column).annotate(rows=Count("*")))


class CountsSerializer(serializers.Serializer):
    total = serializers.IntegerField(help_text="How many there are.")
    counts = serializers.DictField(
        child=serializers.IntegerField(),
        help_text="How many of each sort; 0 for one there is only outside the days asked for.",
    )


class MonthSerializer(serializers.Serializer):
    month = serializers.DateField(help_text="Any day of the month.")


class DaysSerializer(serializers.Serializer):
    days = serializers.ListField(
        child=serializers.DateField(), help_text="The days of the month that have any, in your own time zone."
    )


def days_of_month(queryset, column, query):
    """The answer to `DaysSerializer`, for the month `query` asks for."""
    asked = MonthSerializer(data=query)
    asked.is_valid(raise_exception=True)
    first = asked.validated_data["month"].replace(day=1)
    days = [first.replace(day=number) for number in range(1, monthrange(first.year, first.month)[1] + 1)]
    # Counted between the same bounds the filters use, rather than cut to days by the database, which knows other
    # time zones than Python does.
    found = queryset.filter(_since(column, first) & _until(column, days[-1])).aggregate(
        **{f"day_{day.day}": Count("pk", filter=_since(column, day) & _until(column, day)) for day in days}
    )
    return {"days": [day for day in days if found[f"day_{day.day}"]]}
