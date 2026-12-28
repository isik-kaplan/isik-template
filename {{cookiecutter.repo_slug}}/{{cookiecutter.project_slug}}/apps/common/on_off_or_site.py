"""A setting that is on, off or `site`, for the admin's site settings to decide. Read at startup, so it imports
nothing that needs Django set up."""

from collections.abc import Iterable

from django.core.exceptions import ImproperlyConfigured


SITE = "site"
ANSWERS = {"on": True, "off": False, SITE: SITE}


def on_off_or_site(name: str, value: str) -> bool | str:
    try:
        return ANSWERS[value.strip().lower()]
    except KeyError:
        raise ImproperlyConfigured(f"{name} is {value!r}; it is one of {', '.join(ANSWERS)}") from None


def number_or_site(name: str, value: str) -> int | str:
    value = value.strip().lower()
    if value == SITE:
        return SITE
    if not value.isdecimal():
        raise ImproperlyConfigured(f"{name} is {value!r}; it is a whole number, 0 for off, or site")
    return int(value)


def between(name: str, value: int, least: int, most: int) -> int:
    """The same limits the site settings hold staff to, for the environment."""
    if not least <= value <= most:
        raise ImproperlyConfigured(f"{name} is {value}; it is from {least} to {most}")
    return value


def one_of(name: str, value: str, known: Iterable[str]) -> str:
    if value not in known:
        raise ImproperlyConfigured(f"{name} is {value!r}; it is one of {', '.join(known)}")
    return value
