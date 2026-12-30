import pytest
from isik.django.apps.permissions.rows import rows_named

from apps.invitations.models import PublicInvitation
from apps.invitations.services import issue_direct_invitation
from apps.invitations.tokens import mint
from apps.users.models.user import User
from apps.users.tests import conftest as users
from apps.users.tests.conftest import PASSWORD, signup_names


# Shared with the users app's tests.
alice = users.alice
signed_in = users.signed_in
headless = users.headless
{%- if cookiecutter.social_login != "excluded" %}
providers = users.providers
{%- endif %}


@pytest.fixture
def boss(db):
    return User.objects.create_superuser(username="boss", email="boss@example.test", password=PASSWORD)


def invited(issuer, email="new@example.test", **kwargs):
    return issue_direct_invitation(email=email, issued_by=issuer, **kwargs)


def a_link(issuer, **fields):
    token, token_hash = mint()
    link = PublicInvitation.objects.create(
        token_hash=token_hash, token=token, issued_by=issuer, label="a link", **fields
    )
    return link, token


def holding(*names):
    return list(rows_named(names))


def signing_up(email, handle="newcomer"):
    signup = {"email": email, "password": PASSWORD, **signup_names(handle)}
{%- if cookiecutter.phone == "required" %}
    signup["phone"] = "+14155550123"
{%- endif %}
    return signup
