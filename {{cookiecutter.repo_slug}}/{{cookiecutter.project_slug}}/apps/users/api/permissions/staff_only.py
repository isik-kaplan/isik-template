from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission


class StaffOnly(SignedInPermission):
    """Staff and superusers, for read-only views of the whole deployment."""

    message = _("Only staff may see this.")

    def allows(self, user, request, view):
        return user.is_staff or user.is_superuser
