from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class ReadsEveryAccount(HoldersOnly):
    """Staff, and whoever manages accounts, for what describes accounts, such as the groups and labels there are."""

    permission = Permission.USERS_MANAGE_USER
    staff_read = True
    message = _("You cannot see other people's accounts.")

    def allows(self, user, request, view):
        return user.may_see_every_account
