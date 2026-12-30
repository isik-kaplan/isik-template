from apps.common.api.days import SinceDay, UntilDay, day_filters


def test_the_two_ends_of_the_days_asked_for():
    filters = day_filters("seen_at")

    assert {name: (type(each), each.field_name, each.extra["help_text"]) for name, each in filters.items()} == {
        "happened_from": (SinceDay, "seen_at", "From this day on, in your own time zone."),
        "happened_until": (UntilDay, "seen_at", "Up to and including this day, in your own time zone."),
    }
