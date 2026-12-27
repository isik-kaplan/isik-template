from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import reading

from apps.users.api.permissions.holders_only import HoldersOnly


class StaffReadHoldersChange(HoldersOnly):
    """Holders of `permission` read and change; staff and superusers keep the read, so `is_staff` carries no write."""

    staff_read = True
    message = _("Only staff may see this, and changing it takes its own permission.")

    def allows(self, user, request, view):
        return self.holds(user) or (reading(request) and (user.is_staff or user.is_superuser))
