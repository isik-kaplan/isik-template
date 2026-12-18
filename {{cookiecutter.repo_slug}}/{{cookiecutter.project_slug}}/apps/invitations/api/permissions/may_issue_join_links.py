from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayIssueJoinLinks(StaffReadHoldersChange):
    permission = Permission.INVITATIONS_ISSUE_PUBLIC_INVITATION
