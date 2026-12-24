from allauth.headless.constants import Client
from django.urls import path

from apps.users.apple_in_browser.views.apple_answered import AppleAnsweredView
from apps.users.apple_in_browser.views.ask_apple import AskAppleView
from apps.users.apple_in_browser.views.hand_over_apple_token import HandOverAppleTokenView
from apps.users.headless_urls import while_social_login_is_on


urlpatterns = [
    path("authorize", while_social_login_is_on(AskAppleView.as_view()), name="ask_apple"),
    # Registered at Apple as a return URL of the Services ID.
    path("answer", while_social_login_is_on(AppleAnsweredView.as_view()), name="apple_answered"),
    path(
        "token",
        while_social_login_is_on(HandOverAppleTokenView.as_api_view(client=Client.APP)),
        name="hand_over_apple_token",
    ),
]
