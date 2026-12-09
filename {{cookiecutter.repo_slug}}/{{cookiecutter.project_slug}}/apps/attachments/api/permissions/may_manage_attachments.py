from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageAttachments(StaffReadHoldersChange):
    permission = Permission.ATTACHMENTS_MANAGE_ATTACHMENT
