from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageDocuments(StaffReadHoldersChange):
    permission = Permission.LEGAL_MANAGE_DOCUMENT
