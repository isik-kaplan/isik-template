import sys

import pytest
from django.apps import apps
from django.http import Http404
from oauth2_provider import urls as oauth2_provider_urls

from apps.oauth_provider import checks, urls
from apps.oauth_provider.tests.conftest import auth_host, o


ENDPOINTS = [
    "authorize",
    "device-authorization",
    "token",
    "revoke-token",
    "oidc-connect-discovery-info",
    "jwks-info",
    "user-info",
]


@pytest.mark.django_db
@pytest.mark.parametrize("name", [*ENDPOINTS, "oauth-server-metadata"])
def test_nothing_of_the_provider_answers_while_it_is_off(client, settings, name):
    settings.OAUTH_PROVIDER_MODE = "off"

    assert client.get(o(name), HTTP_HOST=auth_host()).status_code == 404


@pytest.mark.django_db
def test_the_discovery_document_names_this_issuer_and_its_endpoints(client, provider):
    response = client.get(o("oidc-connect-discovery-info"), HTTP_HOST=auth_host())

    assert response.status_code == 200
    document = response.json()
    assert document["issuer"] == f"http://{auth_host()}/o"
    assert document["authorization_endpoint"] == f"http://{auth_host()}/o/authorize/"
    assert document["scopes_supported"] == ["openid", "profile", "email"]


@pytest.mark.django_db
def test_the_signing_key_is_published(client, provider):
    keys = client.get(o("jwks-info"), HTTP_HOST=auth_host()).json()["keys"]

    assert [key["alg"] for key in keys] == ["RS256"]


def test_a_served_route_hands_its_view_everything_the_url_captured(settings):
    from apps.oauth_provider.urls import served_while_on

    settings.OAUTH_PROVIDER_MODE = "public"

    def view(request, *args, **kwargs):
        return (request, args, kwargs)

    assert served_while_on(view)("the-request", "a", b="c") == ("the-request", ("a",), {"b": "c"})


@pytest.mark.parametrize(
    "name",
    ["device", "device-confirm", "dcr-register", "introspect", "register", "list", "authorized-token-list"],
)
def test_the_flows_this_provider_does_not_offer_are_not_routed(name):
    from django.urls import NoReverseMatch

    with pytest.raises(NoReverseMatch):
        o(name)


def test_every_route_the_toolkit_ships_is_decided_about_once():
    sets = (urls.SERVED, urls.OVERRIDDEN, urls.NOT_SERVED)

    assert urls.shipped_route_names() == set().union(*sets)
    assert sum(map(len, sets)) == len(set().union(*sets))
    assert checks.every_toolkit_route_is_decided(None) == []


def _decided():
    return {*urls.SERVED, *urls.OVERRIDDEN, *urls.NOT_SERVED}


def test_a_route_the_toolkit_adds_is_reported(monkeypatch):
    monkeypatch.setattr(urls, "shipped_route_names", lambda: {*_decided(), "new", "newer"})

    (error,) = checks.every_toolkit_route_is_decided(None)

    assert error.id == "oauth_provider.E002"
    assert error.msg == "django-oauth-toolkit ships routes nobody decided about: new, newer."
    assert error.hint == "Name each in SERVED or NOT_SERVED in apps/oauth_provider/urls.py."


def test_a_name_the_toolkit_stopped_shipping_is_reported(monkeypatch):
    monkeypatch.setattr(urls, "shipped_route_names", lambda: _decided() - {"device", "list"})

    (error,) = checks.every_toolkit_route_is_decided(None)

    assert error.id == "oauth_provider.E003"
    assert error.msg.endswith("no longer ships: device, list.")
    assert error.hint == "Drop each, and check whether a rename put back a route that was not served."


def test_a_served_route_is_not_found_while_the_provider_is_off(settings):
    """Called here rather than through the routes: those were wrapped at import, before any test could change what
    wraps them."""
    settings.OAUTH_PROVIDER_MODE = "off"

    with pytest.raises(Http404):
        urls.served_while_on(lambda request: "answered")("the-request")


def test_a_route_dot_ships_is_served_where_dot_put_it_and_only_while_the_provider_is_on(settings):
    shipped = next(pattern for pattern in oauth2_provider_urls.urlpatterns if pattern.name == "token")

    served = urls._served(shipped)

    assert (served.pattern, served.name, served.callback.__wrapped__) == (shipped.pattern, "token", shipped.callback)
    settings.OAUTH_PROVIDER_MODE = "off"
    with pytest.raises(Http404):
        served.callback("the-request")


def test_ready_loads_the_schema_extension_and_the_checks(monkeypatch):
    for module in ("apps.oauth_provider.schema", "apps.oauth_provider.checks"):
        monkeypatch.delitem(sys.modules, module)

    apps.get_app_config("oauth_provider").ready()

    assert {"apps.oauth_provider.schema", "apps.oauth_provider.checks"} <= sys.modules.keys()
