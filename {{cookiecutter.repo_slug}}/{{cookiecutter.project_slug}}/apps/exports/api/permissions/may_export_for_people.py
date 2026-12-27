from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MayExportForPeople(HoldersOnly):
    """Holders of users:export:user, whatever the switch says: they answer a request made some other way."""

    permission = Permission.USERS_EXPORT_USER
    message = _("You cannot prepare a copy of other people's data.")
