"""Personal access tokens: not OAuth, since no application is involved, but limited like one."""

import hashlib

from django.db import transaction

from apps.common.issued_tokens import issue
from apps.tokens.models import PersonalAccessToken


# Tells one from an application's token.
SORT = "pat"


def checksum(token):
    return hashlib.sha256(token.encode()).hexdigest()


@transaction.atomic
def make_token(*, user, scopes, **fields):
    """The token itself is on `issued_token`, and nowhere else."""
    token = issue(SORT)
    personal_access_token = PersonalAccessToken.objects.create(user=user, token_checksum=checksum(token), **fields)
    personal_access_token.scopes.set(scopes)
    personal_access_token.issued_token = token
    return personal_access_token
