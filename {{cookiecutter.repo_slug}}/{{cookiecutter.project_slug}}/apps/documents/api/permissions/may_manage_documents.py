from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayManageDocuments(StaffReadHoldersChange):
    # Legal is the one kind there is; a second gets a permission of its own, looked up by the document's kind.
    permission = Permission.DOCUMENTS_MANAGE_LEGAL
