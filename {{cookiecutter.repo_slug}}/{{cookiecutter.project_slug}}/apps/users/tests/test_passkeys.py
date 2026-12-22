import base64
import hashlib

import pytest
from allauth.core import context as allauth_context
from allauth.mfa.webauthn.internal import auth
from django.conf import settings
from django.test import RequestFactory

from apps.users import passkeys
from apps.users.app_links import android_origins


CERTIFICATE = hashlib.sha256(b"the app's signing certificate").digest()
FINGERPRINT = ":".join(f"{byte:02X}" for byte in CERTIFICATE)
ANDROID_ORIGIN = "android:apk-key-hash:" + base64.urlsafe_b64encode(CERTIFICATE).decode().rstrip("=")


def test_a_fingerprint_becomes_the_origin_android_signs_with():
    assert android_origins(FINGERPRINT) == {ANDROID_ORIGIN}


def test_several_fingerprints_with_blanks_and_spaces_each_become_one():
    other = hashlib.sha256(b"a local build's").digest()
    origins = android_origins(f" {FINGERPRINT} ,, {other.hex()} ,")

    assert origins == {ANDROID_ORIGIN, "android:apk-key-hash:" + base64.urlsafe_b64encode(other).decode().rstrip("=")}


def test_an_origin_keeps_every_character_but_the_padding():
    # Three bytes need no padding, and these end in an X.
    assert android_origins("00:00:17") == {"android:apk-key-hash:AAAX"}


def test_no_fingerprint_lets_in_no_app():
    assert android_origins("") == frozenset()


def test_allauth_builds_its_webauthn_server_with_ours(monkeypatch):
    assert auth.get_server is passkeys.get_server
    # Installed at startup, so once more here, where a test sees it.
    monkeypatch.setattr(auth, "get_server", None)
    passkeys.install()
    assert auth.get_server is passkeys.get_server


@pytest.mark.parametrize(
    ("allowed", "origin", "verified"),
    [
        (frozenset(), f"https://{settings.PARENT_HOST}", True),
        (frozenset(), f"https://auth.{settings.PARENT_HOST}", True),
        (frozenset(), "https://elsewhere.test", False),
        (frozenset(), ANDROID_ORIGIN, False),
        (frozenset({ANDROID_ORIGIN}), ANDROID_ORIGIN, True),
        (frozenset({ANDROID_ORIGIN}), "android:apk-key-hash:someone-else", False),
    ],
)
def test_the_site_and_the_apps_own_android_origins_are_verified_and_nothing_else(settings, allowed, origin, verified):
    settings.MFA_WEBAUTHN_ANDROID_ORIGINS = allowed
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{settings.PARENT_HOST}")

    with allauth_context.request_context(request):
        server = passkeys.get_server()

    assert server.rp.id == settings.PARENT_HOST
    assert server._verify(origin) is verified


def test_an_insecure_origin_is_let_in_only_where_allauth_allows_it(settings):
    settings.MFA_WEBAUTHN_ALLOW_INSECURE_ORIGIN = True
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{settings.PARENT_HOST}")

    with allauth_context.request_context(request):
        server = passkeys.get_server()

    assert server._verify("http://localhost:3000") is True


def test_a_passkey_answered_inside_another_sites_frame_is_refused(settings):
    request = RequestFactory().get("/", HTTP_HOST=f"auth.{settings.PARENT_HOST}")

    with allauth_context.request_context(request):
        server = passkeys.get_server()

    assert server._verify_top_origin("https://elsewhere.test") is False
