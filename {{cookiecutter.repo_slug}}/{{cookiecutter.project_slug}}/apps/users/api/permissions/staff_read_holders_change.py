from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission, reading


class StaffReadHoldersChange(SignedInPermission):
    """Holders of `permission` read and change; staff and superusers keep the read, so `is_staff` carries no write."""

    permission = None
    message = _("Only staff may see this, and changing it takes its own permission.")

    def allows(self, user, request, view):
        return user.has_perm(self.permission) or (reading(request) and (user.is_staff or user.is_superuser))
