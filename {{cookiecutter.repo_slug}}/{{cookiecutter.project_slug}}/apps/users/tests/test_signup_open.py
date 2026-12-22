"""The site settings' signup policy: whether anybody new may sign up, by password or through a provider."""

import pytest
{%- if cookiecutter.social_login != "excluded" %}
from django.test import RequestFactory
{%- endif %}

{%- if cookiecutter.social_login != "excluded" %}

from apps.users.adapters.social_account import SocialAccountAdapter
{%- endif %}
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.tests.conftest import PASSWORD, signup_names


SignupPolicy = SiteSettings.SignupPolicy


@pytest.mark.django_db
@pytest.mark.parametrize("policy", [SignupPolicy.INVITATIONS, SignupPolicy.CLOSED])
def test_a_signup_with_no_invitation_is_refused_unless_signups_are_open(headless, policy):
    SiteSettings.objects.create(signup_policy=policy)

    # A signup allauth would accept, so only the policy can be what refuses it.
    signup = {"email": "new@example.test", "password": PASSWORD, **signup_names("new")}
{%- if cookiecutter.phone == "required" %}
    signup["phone"] = "+14155550123"
{%- endif %}
    response = headless.call("POST", "account:signup", signup)

    assert response.status_code == 403
    assert not User.objects.filter(email="new@example.test").exists()


@pytest.mark.django_db
def test_signups_are_open_where_nobody_has_said_otherwise(headless):
    assert headless.call("GET", "config").json()["data"]["account"]["is_open_for_signup"] is True


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("policy", "open_"), [(SignupPolicy.OPEN, True), (SignupPolicy.INVITATIONS, False), (SignupPolicy.CLOSED, False)]
)
def test_the_apps_hear_from_allauth_whether_signups_are_open(headless, policy, open_):
    SiteSettings.objects.create(signup_policy=policy)

    config = headless.call("GET", "config").json()["data"]

    assert config["account"]["is_open_for_signup"] is open_


@pytest.mark.django_db
def test_a_change_of_policy_is_heard_on_the_next_request(headless):
    settings_row = SiteSettings.objects.create(signup_policy=SignupPolicy.OPEN)
    assert headless.call("GET", "config").json()["data"]["account"]["is_open_for_signup"] is True

    settings_row.signup_policy = SignupPolicy.CLOSED
    settings_row.save()

    assert headless.call("GET", "config").json()["data"]["account"]["is_open_for_signup"] is False

{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("policy", "open_"), [(SignupPolicy.OPEN, True), (SignupPolicy.INVITATIONS, False), (SignupPolicy.CLOSED, False)]
)
def test_a_provider_signs_up_nobody_new_unless_signups_are_open(policy, open_):
    SiteSettings.objects.create(signup_policy=policy)
    request = RequestFactory().get("/")
    request.session = {}

    assert SocialAccountAdapter().is_open_for_signup(request, sociallogin=None) is open_
{%- endif %}
