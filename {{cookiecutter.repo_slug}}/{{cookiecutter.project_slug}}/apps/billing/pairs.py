"""Read before Django is set up: settings.py parses its billing variables with it."""

from django.core.exceptions import ImproperlyConfigured


def pairs(variable, values):
    """`["a=b", "c=d"]`, as a comma-separated variable gives it, as `{"a": "b", "c": "d"}`."""
    return {key: mapped[-1] for key, mapped in lists(variable, values).items()}


def lists(variable, values):
    """The same, where a key may be given more than once: `["a=b", "a=c"]` is `{"a": ["b", "c"]}`."""
    found = {}
    for value in values:
        key, equals, mapped = (part.strip() for part in value.partition("="))
        if not (key and equals and mapped):
            raise ImproperlyConfigured(f"{variable} is comma-separated key=value pairs; {value!r} isn't one")
        found.setdefault(key, []).append(mapped)
    return found
