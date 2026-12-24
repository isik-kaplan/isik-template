"""Apple's answer to Android, which has no Apple sheet and asks in the browser instead.

Two halves are needed to collect it, as in PKCE: the secret, whose digest is the `state` Apple is asked with and
which never leaves the app, and the code, which only the browser that signed in brings back. So neither an app that
catches the link home nor somebody who sent the person a link of their own making ends up with the token."""

import base64
import hashlib
import re
import secrets

import jwt
from django.core.cache import cache


# An unpadded base64url SHA-256, and what secrets.token_urlsafe() gives.
DIGEST = re.compile(r"[A-Za-z0-9_-]{43}")
# Seconds: the app asks as soon as it is back in front.
KEPT_FOR = 120


def digest_of(text):
    return base64.urlsafe_b64encode(hashlib.sha256(text.encode()).digest()).rstrip(b"=").decode()


def _key(state, code):
    return f"apple_in_browser:{digest_of(f'{state}:{code}')}"


def keep(state, token):
    """The code that collects it, once."""
    code = secrets.token_urlsafe()
    cache.set(_key(state, code), token, KEPT_FOR)
    return code


def collect(secret, code):
    """The token, if it carries the state this secret makes as its nonce. Its signature is checked where it signs in."""
    state = digest_of(secret)
    key = _key(state, code)
    token = cache.get(key)
    # Of two asking at once, only the one that deletes it has it.
    if token is None or not cache.delete(key):
        return None
    try:
        claims = jwt.decode(token, options={"verify_signature": False})
    except jwt.PyJWTError:
        return None
    return token if claims.get("nonce") == state else None
