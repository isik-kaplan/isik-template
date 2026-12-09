{%- if cookiecutter.social_login != "excluded" -%}
from django.urls import path

{% endif -%}
from apps.users.reauthentication.routing import gated_headless_urlpatterns
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.reauthentication.views.prove_with_provider import ProveWithProviderView
{%- endif %}


urlpatterns = [
    *gated_headless_urlpatterns(),
{%- if cookiecutter.social_login != "excluded" %}
    path("browser/auth/provider/reauthenticate", ProveWithProviderView.as_view(), name="prove_with_provider"),
{%- endif %}
]
