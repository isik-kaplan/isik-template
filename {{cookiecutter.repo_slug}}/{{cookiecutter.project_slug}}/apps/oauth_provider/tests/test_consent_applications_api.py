import pytest

from apps.common.links import api_path
from apps.oauth_provider.tests.conftest import set_approval


def _asked(client, client_id):
    return client.get(api_path("oauth_provider:consent-applications-detail", client_id))


@pytest.mark.django_db
def test_the_consent_page_learns_who_asks_from_the_server(client, provider, application, signed_in):
    response = _asked(client, application.client_id)

    assert response.status_code == 200
    assert response.json() == {"name": "Acme Notes", "description": "Notes about the people you work with."}


@pytest.mark.django_db
def test_nobody_signed_out_is_told_who_asks(client, provider, application):
    assert _asked(client, application.client_id).status_code in (401, 403)


@pytest.mark.django_db
@pytest.mark.parametrize("client_id", ["nobody", "a%00b"])
def test_an_unknown_application_is_not_found(client, provider, application, signed_in, client_id):
    path = api_path("oauth_provider:consent-applications-detail", "CID").replace("CID", client_id)

    assert client.get(path).status_code == 404


@pytest.mark.django_db
@pytest.mark.parametrize("approval", ["pending", "withdrawn", "disabled"])
def test_an_application_that_is_not_approved_is_not_found(client, provider, application, signed_in, approval):
    set_approval(application, approval)

    assert _asked(client, application.client_id).status_code == 404


@pytest.mark.django_db
def test_an_application_that_asks_by_device_code_is_not_found(client, provider, application, signed_in):
    type(application).objects.filter(pk=application.pk).update(
        authorization_grant_type="urn:ietf:params:oauth:grant-type:device_code"
    )

    assert _asked(client, application.client_id).status_code == 404
