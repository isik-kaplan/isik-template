from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageEndpoints(StaffReadHoldersChange):
    """An endpoint receives the whole deployment's notices, so pointing one takes more than being staff."""

    permission = Permission.NOTIFICATIONS_MANAGE_WEBHOOK_ENDPOINT
