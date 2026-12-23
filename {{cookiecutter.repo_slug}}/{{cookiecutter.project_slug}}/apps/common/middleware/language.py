from django.conf import settings
from django.utils import translation
from django.utils.translation.trans_real import parse_accept_lang_header
from isik.django.apps.common.middleware import Middleware

from apps.users.site_decides import offered_languages


def negotiated(request, offered):
    """The browser's first preference that is offered (`es-mx` finds `es`), else the default."""
    for accepted, _quality in parse_accept_lang_header(request.headers.get("Accept-Language", "")):
        try:
            language = translation.get_supported_language_variant(accepted)
        except LookupError:
            continue
        if language in offered:
            return language
    return settings.LANGUAGE_CODE


class UserLanguageMiddleware(Middleware):
    """The user's saved language, else the browser's, of those offered: LocaleMiddleware can't prefer a stored one."""

    def __call__(self, request):
        offered = offered_languages()
        user_language = getattr(request.user, "language", None)
        language = user_language if user_language in offered else negotiated(request, offered)
        translation.activate(language)
        request.LANGUAGE_CODE = language
        try:
            response = self.get_response(request)
        finally:
            translation.deactivate()
        # Name casing is unobservable (Django headers are case-insensitive); see mutation-equivalents.toml.
        response.headers["Content-Language"] = language
        return response
