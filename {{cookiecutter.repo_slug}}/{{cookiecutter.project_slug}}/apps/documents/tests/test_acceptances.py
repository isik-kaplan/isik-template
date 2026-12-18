{%- if cookiecutter.social_login == "excluded" -%}
"""A signup, through the form or the account adapter, agrees to each document's version in force, in the language it
read."""
{%- else -%}
"""A signup, by password or social login, agrees to each document's version in force, in the language it read."""
{%- endif %}

from types import SimpleNamespace

import pytest
{%- if cookiecutter.social_login != "excluded" %}
from allauth.socialaccount.models import SocialAccount, SocialLogin
{%- endif %}
from django.conf import settings
from django.contrib.sessions.middleware import SessionMiddleware
from django.test import RequestFactory
from django.utils import translation

from apps.documents.models.acceptance import Acceptance
from apps.documents.models.document import Document
from apps.documents.tests.conftest import published
from apps.users.adapters.account import AccountAdapter
{%- if cookiecutter.social_login != "excluded" %}
from apps.users.adapters.social_account import SocialAccountAdapter
{%- endif %}
from apps.users.models.user import User
from apps.users.tests.conftest import PASSWORD, signup_names


def _sign_up(client, username):
    host = f"auth.{settings.PARENT_HOST}"
    client.get("/v0/browser/auth/session", HTTP_HOST=host)
    client.post(
        "/v0/browser/auth/signup",
        data={
            **signup_names(username),
            "email": f"{username}@example.test",
{%- if cookiecutter.phone == "required" %}
            "phone": "+14155550123",
{%- endif %}
            "password": PASSWORD,
        },
        content_type="application/json",
        HTTP_HOST=host,
        HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
    )
    return User.objects.get(email=f"{username}@example.test")


{%- if cookiecutter.social_login == "excluded" %}


def _adapter_sign_up(username):
    """The other way a signup is saved: the account adapter alone, as allauth's own flows call it."""
    request = RequestFactory().get("/")
    SessionMiddleware(lambda request: None).process_request(request)
    form = SimpleNamespace(
        cleaned_data={"username": username, "email": f"{username}@example.test", "password1": PASSWORD}
    )
    AccountAdapter().save_user(request, User(), form)
    return User.objects.get(username=username)
{%- else %}


def _adapter_sign_up(username, form=None):
    """A signup through a provider, saved by the social adapter."""
    request = RequestFactory().get("/")
    SessionMiddleware(lambda request: None).process_request(request)
    sociallogin = SocialLogin(
        user=User(username=username, email=f"{username}@example.test"),
        account=SocialAccount(provider="github", uid=f"uid-{username}"),
    )
    SocialAccountAdapter().save_user(request, sociallogin, form=form)
    return User.objects.get(pk=sociallogin.user.pk)
{%- endif %}


def _agreed(user):
    return sorted((a.text.version.document.key, a.text.version.label, a.text.language) for a in user.acceptances.all())


@pytest.mark.django_db
def test_a_password_signup_agrees_to_every_document_in_force(client):
    published("terms-of-service")
    published("privacy-policy")
    published("privacy-policy")

    user = _sign_up(client, "jane")

    assert _agreed(user) == [("privacy-policy", "2", "en"), ("terms-of-service", "1", "en")]


{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.django_db
def test_a_social_signup_agrees_too(client):
    published()

    assert _agreed(_adapter_sign_up("sam")) == [("terms-of-service", "1", "en")]


@pytest.mark.django_db
def test_a_social_signup_finished_on_the_signup_form_keeps_what_the_form_chose():
    published()
    form = SimpleNamespace(cleaned_data={"username": "chosen", "email": "chosen@example.test"})

    user = _adapter_sign_up("suggested", form=form)

    assert user.username == "chosen"
    assert _agreed(user) == [("terms-of-service", "1", "en")]
{%- endif %}


@pytest.mark.django_db
def test_a_signup_agrees_to_nothing_while_nothing_is_published(client):
    Document.objects.get_or_create(key="terms-of-service")[0].new_draft()

    for user in (_sign_up(client, "jane"), _adapter_sign_up("sam")):
        assert _agreed(user) == []


@pytest.mark.django_db
def test_a_signup_agrees_to_the_text_in_its_own_language(client, a_second_language):
    version = published()
    draft = version.new_draft()
    draft.texts.create(language="tr", body=version.texts.get().body)
    draft.publish()

    with translation.override("tr"):
        user = _adapter_sign_up("sam")

    assert _agreed(user) == [("terms-of-service", "2", "tr")]


@pytest.mark.django_db
def test_an_account_made_outside_signup_agrees_to_nothing():
    published()

    user = User.objects.create_user(username="admin-made", email="admin-made@example.test", password=PASSWORD)

    assert _agreed(user) == []


@pytest.mark.django_db
def test_an_account_the_caller_saves_itself_agrees_once_saved(django_capture_on_commit_callbacks):
    """`commit=False`, as allauth does with phone numbers on: saved after the adapter, and agreeing by commit."""
    published()
    form = SimpleNamespace(cleaned_data={"username": "later", "email": "later@example.test", "password1": PASSWORD})

    with django_capture_on_commit_callbacks(execute=True):
        user = AccountAdapter().save_user(RequestFactory().get("/"), User(), form, commit=False)
        assert not User.objects.filter(username="later").exists()
        user.save()

    assert _agreed(user) == [("terms-of-service", "1", "en")]


@pytest.mark.django_db
def test_an_account_never_saved_agrees_to_nothing(django_capture_on_commit_callbacks):
    published()
    form = SimpleNamespace(cleaned_data={"username": "never", "email": "never@example.test", "password1": PASSWORD})

    with django_capture_on_commit_callbacks(execute=True):
        AccountAdapter().save_user(RequestFactory().get("/"), User(), form, commit=False)

    assert not Acceptance.objects.exists()


@pytest.mark.django_db
def test_a_signup_agrees_to_nothing_in_a_document_with_no_text_it_could_read(client, a_second_language):
    published(language="tr")

    assert _agreed(_adapter_sign_up("sam")) == []


@pytest.mark.django_db
def test_an_account_the_adapter_saves_agrees_at_once():
    """With phone numbers on, allauth's set_phone() saves too; a form with no number shows save_user()'s own."""
    published()
    form = SimpleNamespace(cleaned_data={"username": "now", "email": "now@example.test", "password1": PASSWORD})

    AccountAdapter().save_user(RequestFactory().get("/"), User(), form)

    assert _agreed(User.objects.get(username="now")) == [("terms-of-service", "1", "en")]
