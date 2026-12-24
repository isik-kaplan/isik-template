from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.users.permissions import Permission


class MayExportForPeople(SignedInPermission):
    """Holders of users:export:user, whatever the switch says: they answer a request made some other way."""

    message = _("You cannot prepare a copy of other people's data.")

    def allows(self, user, request, view):
        return user.has_perm(Permission.USERS_EXPORT_USER)
