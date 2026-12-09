from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayRevokeTokens(StaffReadHoldersChange):
    """Staff see everybody's tokens; whoever manages accounts revokes them."""

    permission = Permission.USERS_MANAGE_USER
