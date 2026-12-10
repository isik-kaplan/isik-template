"""SOCIAL_LOGIN__ENABLED off: no provider is offered, accepted or asked about, and SSO-only can't be on."""

import pytest
from allauth.socialaccount.models import SocialAccount
from django.core.exceptions import ImproperlyConfigured

from apps.common.links import api_path
from apps.users.social_login import social_login_only
from apps.users.tests.conftest import OIDC_PROVIDER_ID


@pytest.mark.parametrize("debug", [False, True])
def test_signing_in_only_through_providers_refuses_to_start_with_social_login_off(debug):
    with pytest.raises(ImproperlyConfigured) as error:
        social_login_only(True, ["google"], debug=debug, enabled=False)

    assert str(error.value) == (
        "SOCIAL_LOGIN__ONLY needs SOCIAL_LOGIN__ENABLED on: passwords are off, so nobody could sign in. "
        "Turn SOCIAL_LOGIN__ENABLED on, or SOCIAL_LOGIN__ONLY off."
    )


def test_passwords_stay_on_with_social_login_off():
    assert social_login_only(False, [], debug=False, enabled=False) is False


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("method", "name", "data"),
    [
        ("GET", "socialaccount:manage_providers", None),
        ("POST", "socialaccount:redirect_to_provider", {"provider": "github", "process": "login"}),
        ("POST", "socialaccount:provider_token", {"provider": "github", "process": "login", "token": {}}),
        ("GET", "socialaccount:provider_signup", None),
    ],
)
def test_the_provider_routes_are_not_found_while_off(headless, signed_in, social_login_off, method, name, data):
    assert headless.call(method, name, data).status_code == 404


@pytest.mark.django_db
def test_the_provider_routes_answer_while_on(headless, signed_in):
    assert headless.call("GET", "socialaccount:manage_providers").status_code == 200


@pytest.mark.django_db
def test_an_account_linked_before_it_was_switched_off_is_no_way_to_prove_it(client, alice, providers, social_login_off):
    alice.set_unusable_password()
    alice.save()
    SocialAccount.objects.create(user=alice, provider=OIDC_PROVIDER_ID, uid="sub-1")
    client.force_login(alice)

    flows = client.get(api_path("users:users-reauthentication")).json()

    assert [flow["id"] for flow in flows] == ["set_password_by_email"]
