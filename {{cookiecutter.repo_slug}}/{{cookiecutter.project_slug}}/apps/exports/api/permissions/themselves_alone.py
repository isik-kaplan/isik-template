from isik.django.drf.permissions import SignedInPermission

from apps.users.impersonation import REFUSED_CODE, REFUSED_MESSAGE, impersonator_pk


class ThemselvesAlone(SignedInPermission):
    """Nobody from support signed in as somebody else: an export is everything about a person at once."""

    message = REFUSED_MESSAGE
    code = REFUSED_CODE

    def allows(self, user, request, view):
        return impersonator_pk(request) is None
