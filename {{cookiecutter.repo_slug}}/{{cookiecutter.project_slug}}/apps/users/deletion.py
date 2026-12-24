"""What deleting an account does, by the name ACCOUNTS__DELETION gives it - isik's two backends, telling the person -
and whether people may ask for it themselves."""

from django.core.exceptions import ImproperlyConfigured


DELETION_BACKENDS = {
    "erase": "apps.users.deletion_backends.EraseAndTell",
    "anonymize": "apps.users.deletion_backends.AnonymizeAndTell",
}


# Set on the instance being deleted to send its person no mail: a child gets none.
UNTOLD = "deleted_untold"


def deletion_backend(name: str) -> str:
    """Fails startup on a name with no backend, which would otherwise surface only when a deletion is due."""
    try:
        return DELETION_BACKENDS[name]
    except KeyError:
        raise ImproperlyConfigured(
            f"ACCOUNTS__DELETION is {name!r}; it is one of {', '.join(DELETION_BACKENDS)}"
        ) from None


SELF_DELETION = {"true": True, "false": False, "site": "site"}


def self_deletion(value: str) -> bool | str:
    """ACCOUNTS__SELF_DELETION: on, off, or `site` for the admin's site settings to decide."""
    try:
        return SELF_DELETION[value.strip().lower()]
    except KeyError:
        raise ImproperlyConfigured(
            f"ACCOUNTS__SELF_DELETION is {value!r}; it is one of {', '.join(SELF_DELETION)}"
        ) from None
