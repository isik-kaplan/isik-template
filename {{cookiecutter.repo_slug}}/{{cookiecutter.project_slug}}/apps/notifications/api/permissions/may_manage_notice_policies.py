from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageNoticePolicies(StaffReadHoldersChange):
    permission = Permission.NOTIFICATIONS_MANAGE_NOTICE_POLICY
