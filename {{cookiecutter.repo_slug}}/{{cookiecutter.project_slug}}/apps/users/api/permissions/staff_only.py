from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import STAFF_ONLY


class StaffOnly(SignedInPermission):
    """Staff and superusers, for read-only views of the whole deployment."""

    message = _("Only staff may see this.")
    code = STAFF_ONLY

    def allows(self, user, request, view):
        return user.is_staff or user.is_superuser
