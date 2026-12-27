from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MayDeleteUsers(HoldersOnly):
    """Holders of users:delete:user. Whose account they may not delete is the view's to check."""

    permission = Permission.USERS_DELETE_USER
    message = _("You cannot delete other people's accounts.")
