"""What a token this project hands out looks like: `<project>_<sort>_v1_<random>`, so whoever finds one, a secret
scanner included, can tell whose it is and what it opens."""

import re
import secrets

from django.conf import settings


# Goes up when what follows it changes, so the tokens made before can still be told apart.
VERSION = "v1"


def token_prefix(name):
    """TOKENS__PREFIX. No underscore, which ends it, and nothing a header or a double click would stop at."""
    if not re.fullmatch(r"[a-z0-9]+", name):
        raise ValueError(f"TOKENS__PREFIX is lowercase letters and digits, not {name!r}")
    return name


def issue(sort):
    return f"{settings.TOKEN_PREFIX}_{sort}_{VERSION}_{secrets.token_urlsafe()}"


def is_of(sort, token):
    """Whether `token` says it is a `sort`: under any project's name or none, so one outlives a change of prefix."""
    return re.match(rf"(?:[a-z0-9]+_)?{sort}_", token) is not None
