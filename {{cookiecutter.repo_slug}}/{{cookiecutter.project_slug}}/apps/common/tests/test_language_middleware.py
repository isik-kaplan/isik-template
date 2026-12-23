import pytest
from django.contrib.auth.models import AnonymousUser
from django.http import HttpResponse
from django.test import RequestFactory

from apps.common.middleware.language import UserLanguageMiddleware


class _User:
    def __init__(self, language):
        self.language = language


def _request(accept_language="", user=None):
    request = RequestFactory().get("/", HTTP_ACCEPT_LANGUAGE=accept_language)
    request.user = user if user is not None else AnonymousUser()
    return request


def test_a_signed_in_users_language_wins_over_the_browsers(settings):
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]
    seen = {}
    middleware = UserLanguageMiddleware(get_response=_capture(seen))

    middleware(_request(accept_language="en", user=_User("tr")))

    assert seen["language"] == "tr"


def test_the_browsers_language_is_used_when_the_user_has_no_preference(settings):
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]
    seen = {}
    middleware = UserLanguageMiddleware(get_response=_capture(seen))

    middleware(_request(accept_language="tr", user=_User("")))

    assert seen["language"] == "tr"


def test_anonymous_visitors_get_the_browsers_language_too(settings):
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]
    seen = {}
    middleware = UserLanguageMiddleware(get_response=_capture(seen))

    middleware(_request(accept_language="tr"))

    assert seen["language"] == "tr"


def test_falls_back_to_language_code_when_neither_names_a_supported_language(settings):
    settings.LANGUAGES = [("en", "English")]
    settings.LANGUAGE_CODE = "en"
    seen = {}
    middleware = UserLanguageMiddleware(get_response=_capture(seen))

    middleware(_request(accept_language="de", user=_User("")))

    assert seen["language"] == "en"


def test_a_users_language_not_in_the_currently_configured_set_is_ignored(settings):
    # Stale: the language was dropped after the user picked it.
    settings.LANGUAGES, settings.OFFERED_LANGUAGES = [("en", "English")], ["en"]
    seen = {}
    middleware = UserLanguageMiddleware(get_response=_capture(seen))

    middleware(_request(accept_language="en", user=_User("tr")))

    assert seen["language"] == "en"


def test_the_request_itself_carries_the_resolved_language(settings):
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]
    seen = {}

    def get_response(request):
        seen["request_language_code"] = request.LANGUAGE_CODE
        return HttpResponse()

    UserLanguageMiddleware(get_response=get_response)(_request(accept_language="tr", user=_User("")))

    assert seen["request_language_code"] == "tr"


def test_the_response_carries_a_content_language_header(settings):
    settings.LANGUAGES = [("en", "English"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]
    middleware = UserLanguageMiddleware(get_response=lambda request: HttpResponse())

    response = middleware(_request(accept_language="tr", user=_User("")))

    assert response.headers["Content-Language"] == "tr"


def test_a_browser_saying_nothing_gets_the_default(settings):
    settings.LANGUAGES, settings.OFFERED_LANGUAGES = [("en", "English"), ("tr", "Turkish")], ["en", "tr"]
    request = RequestFactory().get("/")
    request.user = AnonymousUser()
    seen = {}

    UserLanguageMiddleware(get_response=_capture(seen))(request)

    assert seen["language"] == "en"


def _three_shipped_one_left_out(settings):
    settings.LANGUAGES = [("en", "English"), ("de", "German"), ("tr", "Turkish")]
    settings.OFFERED_LANGUAGES = ["en", "tr"]


def test_a_saved_language_not_offered_gives_way_to_the_browsers(settings):
    _three_shipped_one_left_out(settings)
    seen = {}

    UserLanguageMiddleware(get_response=_capture(seen))(_request(accept_language="tr", user=_User("de")))

    assert seen["language"] == "tr"


@pytest.mark.parametrize(
    ("accept_language", "chosen"),
    [("de, tr;q=0.5", "tr"), ("tr-TR, en;q=0.9", "tr"), ("*, tr;q=0.1", "tr"), ("de, fr", "en"), ("xx-yy", "en")],
)
def test_the_browsers_first_offered_preference_wins(settings, accept_language, chosen):
    _three_shipped_one_left_out(settings)
    seen = {}

    UserLanguageMiddleware(get_response=_capture(seen))(_request(accept_language=accept_language, user=_User("")))

    assert seen["language"] == chosen


def test_translation_is_deactivated_even_if_the_view_raises():
    from django.utils import translation

    def _boom(request):
        raise ValueError("boom")

    middleware = UserLanguageMiddleware(get_response=_boom)
    try:
        middleware(_request(accept_language="tr", user=_User("")))
    except ValueError:
        pass

    # A leaked activation would leave "tr" active for whatever runs next on this thread.
    assert translation.get_language() != "tr"


def _capture(seen):
    from django.utils import translation

    def get_response(request):
        seen["language"] = translation.get_language()
        return HttpResponse()

    return get_response
