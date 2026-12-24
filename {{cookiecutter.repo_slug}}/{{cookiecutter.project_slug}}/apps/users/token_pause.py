"""MFA__PAUSE_TOKENS (or the site settings', where MFA__REQUIRED is site): a token never proves a second factor
itself, so while it's on, the tokens of somebody who must have one and has none answer 403 until they set one up,
then work again. Somebody who still owes their birth date has theirs wait whatever the setting."""

from rest_framework.exceptions import PermissionDenied

from apps.users.age import unanswered
from apps.users.age_gate import AGE_REQUIRED_CODE, AGE_REQUIRED_MESSAGE
from apps.users.second_factor_gate import SECOND_FACTOR_REQUIRED_CODE, SECOND_FACTOR_REQUIRED_MESSAGE
from apps.users.second_factor_requirement import missing
from apps.users.site_decides import mfa_pause_tokens


def refuse_a_paused_token(user):
    if unanswered(user):
        raise PermissionDenied(AGE_REQUIRED_MESSAGE, code=AGE_REQUIRED_CODE)
    if mfa_pause_tokens() and missing(user):
        raise PermissionDenied(SECOND_FACTOR_REQUIRED_MESSAGE, code=SECOND_FACTOR_REQUIRED_CODE)
