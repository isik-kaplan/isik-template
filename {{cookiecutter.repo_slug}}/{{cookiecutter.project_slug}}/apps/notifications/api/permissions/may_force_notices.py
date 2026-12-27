from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MayForceNotices(HoldersOnly):
    """Reaching people who turned such notices off, once a draft says so."""

    permission = Permission.NOTIFICATIONS_FORCE_ONE_OFF_NOTICE
    message = _("You cannot force a notice on people.")

    def has_permission(self, request, view):
        return True

    def has_object_permission(self, request, view, obj):
        return not obj.forced or self.holds(request.user)
