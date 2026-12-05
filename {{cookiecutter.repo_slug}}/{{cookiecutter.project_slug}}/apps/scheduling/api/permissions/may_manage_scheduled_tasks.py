from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageScheduledTasks(StaffReadHoldersChange):
    permission = Permission.SCHEDULING_MANAGE_SCHEDULED_TASK
