from django.urls import include, path
from drf_spectacular.views import SpectacularRedocView, SpectacularSwaggerView
from isik.django.drf.schema_views import SpectacularAPIView


urlpatterns = [
    # One router per app, each its own namespace, so a route's name says which app serves it: users:users-list.
    path("", include("apps.core.api.urls")),
    path("", include("apps.users.api.urls")),
{%- if cookiecutter.oauth_provider != "excluded" %}
    path("", include("apps.oauth_provider.api.urls")),
{%- endif %}
    path("", include("apps.notifications.api.urls")),
{%- if cookiecutter.data_export != "excluded" %}
    path("", include("apps.exports.api.urls")),
{%- endif %}
    path("", include("apps.features.api.urls")),
{%- if cookiecutter.offline != "excluded" %}
    path("", include("apps.offline.api.urls")),
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    path("", include("apps.billing.api.urls")),
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    path("", include("apps.invitations.api.urls")),
{%- endif %}
    path("", include("apps.scheduling.api.urls")),
    path("", include("apps.tasks.api.urls")),
{%- if cookiecutter.__attachments != "excluded" %}
    path("", include("apps.attachments.api.urls")),
    path("", include("apps.references.api.urls")),
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
    path("", include("apps.documents.api.urls")),
{%- endif %}
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    path("schema/swagger-ui/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("schema/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
]
