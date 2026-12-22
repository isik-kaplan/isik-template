"""Signing in with a passkey alone: which origins may answer, and who the ladder lets through on the way in."""

import base64
import uuid

import pytest
from allauth.account.adapter import get_adapter
from allauth.core import context as allauth_context
from django.conf import settings
from django.contrib.sessions.middleware import SessionMiddleware
from django.test import RequestFactory
from hypothesis import given
from hypothesis import strategies as st

from apps.users import passkeys
from apps.users.app_links import android_origins
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User


DIGESTS = st.lists(st.binary(min_size=1, max_size=32), max_size=3)


def _origin(digest):
    return "android:apk-key-hash:" + base64.urlsafe_b64encode(digest).decode().rstrip("=")


@given(digests=DIGESTS, colons=st.booleans(), blanks=st.integers(min_value=0, max_value=2))
def test_each_fingerprint_given_becomes_the_origin_android_signs_with(digests, colons, blanks):
    written = [":".join(f"{byte:02X}" for byte in digest) if colons else digest.hex() for digest in digests]

    assert android_origins(", ".join(written + [" "] * blanks)) == {_origin(digest) for digest in digests}


@given(
    allowed=DIGESTS,
    origin=st.one_of(
        st.binary(min_size=1, max_size=32).map(_origin),
        st.sampled_from([f"https://{settings.PARENT_HOST}", "https://elsewhere.test"]),
    ),
)
def test_only_the_site_and_the_apps_named_android_origins_may_answer(allowed, origin):
    let_in = frozenset(map(_origin, allowed))
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{settings.PARENT_HOST}")
    with pytest.MonkeyPatch.context() as patch, allauth_context.request_context(request):
        patch.setattr(settings, "MFA_WEBAUTHN_ANDROID_ORIGINS", let_in)
        server = passkeys.get_server()

    assert server._verify(origin) is (origin in let_in or origin == f"https://{settings.PARENT_HOST}")


@pytest.mark.django_db
@given(
    policy=st.sampled_from(SiteSettings.LoginPolicy),
    is_active=st.booleans(),
    is_staff=st.booleans(),
    is_superuser=st.booleans(),
)
def test_a_sign_in_no_backend_checked_goes_on_exactly_when_the_ladder_admits_an_active_person(
    policy, is_active, is_staff, is_superuser
):
    settings_row = SiteSettings.current()
    settings_row.login_policy = policy
    settings_row.save()
    name = uuid.uuid4().hex
    person = User.objects.create_user(
        username=name,
        email=f"{name}@example.test",
        is_active=is_active,
        is_staff=is_staff,
        is_superuser=is_superuser,
{%- if cookiecutter.phone == "required" %}
        phone=f"+1415{int(name[:8], 16) % 10**7:07d}",
        phone_verified=True,
{%- endif %}
    )
    request = RequestFactory().post("/")
    SessionMiddleware(lambda request: None).process_request(request)

    with allauth_context.request_context(request):
        refused = get_adapter(request).pre_login(
            request, person, email_verification="none", signal_kwargs=None, email=None, signup=False, redirect_url=None
        )

    admitted = is_active and SiteSettings.LoginPolicy.admits(policy, is_staff=is_staff, is_superuser=is_superuser)
    assert (refused is None) is admitted
