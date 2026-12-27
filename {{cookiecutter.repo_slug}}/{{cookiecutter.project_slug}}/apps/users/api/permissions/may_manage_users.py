from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MayManageUsers(HoldersOnly):
    """A permission rather than a rank, so it can go to non-staff; widening access is checked separately."""

    permission = Permission.USERS_MANAGE_USER
    message = _("You cannot manage other people's accounts.")
