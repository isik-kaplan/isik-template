from apps.users.api.permissions.staff_read_holders_change import StaffReadHoldersChange
from apps.users.permissions import Permission


class MayIssueInvitations(StaffReadHoldersChange):
    permission = Permission.INVITATIONS_ISSUE_INVITATION
