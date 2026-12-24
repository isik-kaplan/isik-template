"""Library behaviours this codebase or mutation-equivalents.toml depends on, proven against the real thing.

A test named by a `verified_by` must make the very call its entry's reason is about, not a stand-in.
"""

{% if cookiecutter.profile_photo != "excluded" -%}
import io
{% endif -%}
from types import SimpleNamespace

import pytest
from allauth.account.adapter import DefaultAccountAdapter
from allauth.account.auth_backends import AuthenticationBackend
from allauth.headless.constants import Client
from allauth.headless.urls import build_urlpatterns
{%- if cookiecutter.social_login != "excluded" %}
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
{%- endif %}
from celery.local import Proxy
from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.http import HttpResponse
from django.test import RequestFactory
from django.urls import URLResolver
{%- if cookiecutter.profile_photo != "excluded" %}
from PIL import Image
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}

from apps.users.models.site_settings import SiteSettings
{%- endif %}


class _Watched:
    """Records every attribute read off it, so a test can assert that nothing was read."""

    def __init__(self):
        object.__setattr__(self, "reads", [])

    def __getattribute__(self, name):
        object.__getattribute__(self, "reads").append(name)
        return object.__getattribute__(self, name)


def test_a_response_header_is_case_insensitive():
    """UserLanguageMiddleware writes "Content-Language"; any spelling of it is the same header."""
    for written in ("Content-Language", "content-language", "CONTENT-LANGUAGE"):
        response = HttpResponse()
        response.headers[written] = "tr"

        assert response.headers["Content-Language"] == "tr"
        assert response["content-language"] == "tr"
        assert sum(1 for name in response.headers if name.lower() == "content-language") == 1


def test_a_request_header_is_found_by_any_spelling():
    """The second-factor gate reads "X-Session-Token"; any spelling of the name finds the same header."""
    request = RequestFactory().get("/", HTTP_X_SESSION_TOKEN="abc")

    for asked in ("X-Session-Token", "x-session-token", "X-SESSION-TOKEN"):
        assert request.headers.get(asked) == "abc"


@pytest.mark.parametrize("spelling", ["Content-Length", "content-length", "CONTENT-LENGTH"])
def test_a_length_is_found_written_and_removed_under_any_spelling(spelling):
    """ContentLengthMiddleware asks for, writes and deletes "Content-Length"."""
    written = HttpResponse()
    written[spelling] = "9"
    assert written["Content-Length"] == "9"
    assert sum(1 for name in written.headers if name.lower() == "content-length") == 1

    found = HttpResponse()
    found["Content-Length"] = "9"
    assert found.has_header(spelling)

    del found[spelling]
    assert not found.has_header("Content-Length")

{%- if cookiecutter.social_login != "excluded" %}


@pytest.mark.django_db
def test_is_open_for_signup_never_reads_the_sociallogin():
    """allauth's social is_open_for_signup asks the account adapter about the request alone."""
    request = RequestFactory().get("/")
    request.session = {}
    watched = _Watched()
    for policy, open_ in ((SiteSettings.SignupPolicy.OPEN, True), (SiteSettings.SignupPolicy.CLOSED, False)):
        SiteSettings.objects.update_or_create(singleton=True, defaults={"signup_policy": policy})
        answers = {DefaultSocialAccountAdapter().is_open_for_signup(request, login) for login in (watched, None)}
        assert answers == {open_}
    assert object.__getattribute__(watched, "reads") == []


def test_populate_user_never_reads_the_request():
    """allauth's populate_user reads only `data` and `sociallogin.user`, so the request cannot matter."""
    data = {"username": "ada", "email": "ada@example.test", "name": "Ada Lovelace"}
    # Prove the probe records reads first, or an empty record means nothing.
    probe = _Watched()
    with pytest.raises(AttributeError):
        _ = probe.META
    assert object.__getattribute__(probe, "reads") == ["META"]

    watched = _Watched()
    users = []
    for request in (watched, None):
        user = get_user_model()()
        DefaultSocialAccountAdapter().populate_user(request, SimpleNamespace(user=user), dict(data))
        users.append((user.username, user.email, user.first_name, user.last_name))

    assert object.__getattribute__(watched, "reads") == []
    assert users[0] == users[1] == ("ada", "ada@example.test", "Ada", "Lovelace")
{%- endif %}


def test_a_watched_object_records_each_read():
    watched = _Watched()

    with pytest.raises(AttributeError):
        watched.anything  # noqa: B018 - the read itself is what's recorded

    assert object.__getattribute__(watched, "reads") == ["anything"]


@pytest.mark.django_db
def test_the_password_backend_never_reads_the_request():
    """allauth's AuthenticationBackend.authenticate hands the request to _authenticate, which never reads it."""
    user = get_user_model().objects.create_user(username="ada", email="ada@example.test", password="horse-battery")
    watched = _Watched()

    found = [
        AuthenticationBackend().authenticate(request, username="ada@example.test", password="horse-battery")
        for request in (watched, None)
    ]

    assert object.__getattribute__(watched, "reads") == []
    assert found == [user, user]


def test_save_user_never_reads_the_request():
    """allauth's save_user hands the request only to populate_username, which never reads it."""
    data = {"username": "ada", "email": "ada@example.test", "password1": "correct horse battery staple"}
    watched = _Watched()
    users = []
    for request in (watched, None):
        user = get_user_model()()
        DefaultAccountAdapter().save_user(request, user, SimpleNamespace(cleaned_data=dict(data)), commit=False)
        users.append((user.username, user.email, user.has_usable_password()))

    assert object.__getattribute__(watched, "reads") == []
    assert users[0] == users[1] == ("ada", "ada@example.test", True)


def test_a_shared_task_is_a_proxy_rather_than_the_task_itself():
    """Why mutmut cannot attribute OnCommitTask.apply_async hits: calls go through celery.local.Proxy."""
    from apps.users.tasks.health_check import ping

    assert type(ping) is Proxy
    # The proxy answers `__class__` with the task's, which is what hides the indirection.
    assert ping.__class__ is type(ping._get_current_object())


@pytest.mark.django_db(transaction=True)
def test_on_commit_runs_after_the_commit_and_never_after_a_rollback():
    """OnCommitTask relies on this: a rolled-back task is never sent, one outside a transaction at once."""
    ran = []

    with pytest.raises(RuntimeError), transaction.atomic():
        transaction.on_commit(lambda: ran.append("rolled back"))
        raise RuntimeError

    with transaction.atomic():
        transaction.on_commit(lambda: ran.append("committed"))
        assert ran == []

    transaction.on_commit(lambda: ran.append("no transaction"))

    assert ran == ["committed", "no transaction"]


@pytest.mark.django_db
def test_postgres_truncates_a_long_identifier_rather_than_refusing_it():
    """Why conftest.py refuses long test database names: Postgres would cut two names down to one."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT %s::name = %s::name, length(%s::name)", ["a" * 63 + "x", "a" * 63 + "y", "a" * 70])
        same, length = cursor.fetchone()

    assert same is True
    assert length == 63


def test_allauths_headless_resolvers_carry_no_default_kwargs():
    """headless_urls.served rebuilds each resolver passing its default_kwargs on, which are always empty."""
    resolvers = []
    for client in Client:
        unwalked = list(build_urlpatterns(client))
        while unwalked:
            pattern = unwalked.pop()
            if isinstance(pattern, URLResolver):
                resolvers.append(pattern)
                unwalked.extend(pattern.url_patterns)

    assert resolvers
    assert all(resolver.default_kwargs == {} for resolver in resolvers)
    assert URLResolver(resolvers[0].pattern, [], None).default_kwargs == {}


def test_a_url_safe_token_defaults_to_32_bytes():
    """`token_urlsafe(None)` draws the module's default entropy, the 32 bytes an invitation's token asks for."""
    import secrets

    assert secrets.DEFAULT_ENTROPY == 32
    assert len(secrets.token_urlsafe(None)) == len(secrets.token_urlsafe(32)) == 43
{%- if cookiecutter.profile_photo != "excluded" %}


def test_pillow_reads_names_in_any_case():
    """profile_photo.squared() names a colour and a format; either spelling draws the same bytes."""

    def drawn(colour, name):
        kept = io.BytesIO()
        Image.new("RGB", (2, 2), colour).save(kept, name, quality=85)
        return kept.getvalue()

    assert drawn("white", "JPEG") == drawn("WHITE", "jpeg")
{%- endif %}
