"""ACCOUNTS__SIGNUP_OPEN: whether anybody new may sign up, by password or through a provider."""

import pytest
{%- if cookiecutter.social_login != "excluded" %}
from django.test import RequestFactory

from apps.users.adapters.social_account import SocialAccountAdapter
{%- else %}
{% endif %}
from apps.users.models.user import User
from apps.users.tests.conftest import PASSWORD, signup_names


@pytest.mark.django_db
def test_a_signup_is_refused_while_signups_are_closed(headless, settings):
    settings.SIGNUP_OPEN = False

    # A signup allauth would accept, so only the switch can be what refuses it.
    signup = {"email": "new@example.test", "password": PASSWORD, **signup_names("new")}
{%- if cookiecutter.phone == "required" %}
    signup["phone"] = "+14155550123"
{%- endif %}
    response = headless.call("POST", "account:signup", signup)

    assert response.status_code == 403
    assert not User.objects.filter(email="new@example.test").exists()


@pytest.mark.django_db
@pytest.mark.parametrize("open_", [True, False])
def test_the_apps_hear_from_allauth_whether_signups_are_open(headless, settings, open_):
    settings.SIGNUP_OPEN = open_

    config = headless.call("GET", "config").json()["data"]

    assert config["account"]["is_open_for_signup"] is open_

{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.parametrize("open_", [True, False])
def test_a_provider_signs_up_nobody_new_while_signups_are_closed(settings, open_):
    settings.SIGNUP_OPEN = open_

    assert SocialAccountAdapter().is_open_for_signup(RequestFactory().get("/"), sociallogin=None) is open_
{%- endif %}
