from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageSiteSettings(StaffReadHoldersChange):
    permission = Permission.USERS_MANAGE_SITE_SETTINGS
