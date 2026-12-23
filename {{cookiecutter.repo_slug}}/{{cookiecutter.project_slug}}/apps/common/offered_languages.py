"""LANGUAGES__OFFERED: which of the languages this build ships people may see and pick. Read at startup, so it
imports nothing that needs Django set up."""

from django.core.exceptions import ImproperlyConfigured


SITE = "site"


def offered_languages(value: str, catalog: list[str], default: str) -> list[str] | str:
    """Empty for every language the build has, a comma-separated list of codes, or `site` for the admin to pick."""
    value = value.strip().lower()
    if value == SITE:
        return SITE
    codes = [code.strip() for code in value.split(",") if code.strip()]
    if not codes:
        return list(catalog)
    unknown = [code for code in codes if code not in catalog]
    if unknown:
        raise ImproperlyConfigured(
            f"LANGUAGES__OFFERED names {', '.join(unknown)}, which this build has no catalog for: {', '.join(catalog)}"
        )
    if default not in codes:
        raise ImproperlyConfigured(f"LANGUAGES__OFFERED leaves out {default}, the language everything falls back to")
    # In the catalog's order, whatever order they were listed in.
    return [code for code in catalog if code in codes]
