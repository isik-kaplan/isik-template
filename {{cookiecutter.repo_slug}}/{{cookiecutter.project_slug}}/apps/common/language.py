from django.utils.translation import get_supported_language_variant

from apps.users.site_decides import offered_languages


def saved_language(user):
    """`user`'s saved language as this deployment spells it (`es-mx` finds `es`), or None when unset, no longer
    shipped or offered, or there is no user to hold one."""
    try:
        language = get_supported_language_variant(user.language)
    except (AttributeError, LookupError):
        return None
    return language if language in offered_languages() else None
