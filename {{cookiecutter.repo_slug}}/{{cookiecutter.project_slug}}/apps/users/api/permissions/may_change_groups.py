from django.utils.translation import gettext_lazy as _

from apps.common.api.refusals import MAY_NOT_GRANT
from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.granting import may_grant
from apps.users.permissions import Permission


class MayChangeGroups(HoldersOnly):
    """Changing a group changes what its members may do, so it is a grant: for staff who hold the permission."""

    permission = Permission.USERS_GRANT_RIGHTS
    message = _("You cannot change groups.")
    # For a holder who isn't staff, whom no permission would let in.
    code = MAY_NOT_GRANT

    def allows(self, user, request, view):
        return may_grant(user)
