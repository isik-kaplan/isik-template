"""Read before Django is set up: settings.py parses its billing variables with it."""

from django.core.exceptions import ImproperlyConfigured


def pairs(variable, values):
    """`["a=b", "c=d"]`, as a comma-separated variable gives it, as `{"a": "b", "c": "d"}`."""
    found = {}
    for value in values:
        key, equals, mapped = (part.strip() for part in value.partition("="))
        if not (key and equals and mapped):
            raise ImproperlyConfigured(f"{variable} is comma-separated key=value pairs; {value!r} isn't one")
        found[key] = mapped
    return found
