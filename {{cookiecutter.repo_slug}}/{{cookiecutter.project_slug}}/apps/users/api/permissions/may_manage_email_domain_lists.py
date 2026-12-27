from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageEmailDomainLists(StaffReadHoldersChange):
    """Who may have an account is the site settings' matter, so theirs is the permission."""

    permission = Permission.USERS_MANAGE_SITE_SETTINGS
