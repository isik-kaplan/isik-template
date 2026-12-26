from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MaySendOneOffNotices(StaffReadHoldersChange):
    permission = Permission.NOTIFICATIONS_SEND_ONE_OFF_NOTICE
