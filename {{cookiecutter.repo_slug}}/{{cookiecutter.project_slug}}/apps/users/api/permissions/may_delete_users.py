from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.users.permissions import Permission


class MayDeleteUsers(SignedInPermission):
    """Holders of users:delete:user. Whose account they may not delete is the view's to check."""

    message = _("You cannot delete other people's accounts.")

    def allows(self, user, request, view):
        return user.has_perm(Permission.USERS_DELETE_USER)
