"""MFA__PAUSE_TOKENS: a token never proves a second factor itself, so while it's on, the tokens of somebody who
must have one and has none answer 403 until they set one up, then work again."""

from django.conf import settings
from rest_framework.exceptions import PermissionDenied

from apps.users.second_factor_gate import SECOND_FACTOR_REQUIRED_CODE, SECOND_FACTOR_REQUIRED_MESSAGE
from apps.users.second_factor_requirement import missing


def refuse_a_paused_token(user):
    if settings.MFA_PAUSE_TOKENS and missing(user):
        raise PermissionDenied(SECOND_FACTOR_REQUIRED_MESSAGE, code=SECOND_FACTOR_REQUIRED_CODE)
