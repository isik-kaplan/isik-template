from allauth.headless.constants import Client
from django.urls import include, path

from apps.users.headless_config import ConfigView


urlpatterns = [
    # Classic allauth urls, even headless: the OAuth provider redirects the browser here.
    path("v0/provider-callback/", include("allauth.urls")),
    # Ahead of allauth's own, to say more than it does.
    path("v0/browser/config", ConfigView.as_api_view(client=Client.BROWSER)),
    path("v0/app/config", ConfigView.as_api_view(client=Client.APP)),
    # Ahead of allauth's own, so the gated routes resolve to the gating views.
    path("v0/", include("apps.users.reauthentication.urls")),
    path("v0/", include("apps.users.headless_urls")),
{%- if cookiecutter.social_login != "excluded" %}
    path("v0/app/auth/provider/apple/", include("apps.users.apple_in_browser.urls")),
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    # Every route 404s while the provider is off.
    path("o/", include("apps.oauth_provider.urls")),
{%- endif %}
]
