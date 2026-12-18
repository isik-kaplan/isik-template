"""The secret in an invitation's URL, and the digest that is all a lookup needs.

Unsalted SHA-256, not a password hash: 256 random bits leave nothing to guess, and a lookup finds the row by digest.
"""

import hashlib
import secrets


def mint():
    """A fresh token and its digest; the token is shown once, in a URL."""
    token = secrets.token_urlsafe(32)
    return token, digest(token)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()
