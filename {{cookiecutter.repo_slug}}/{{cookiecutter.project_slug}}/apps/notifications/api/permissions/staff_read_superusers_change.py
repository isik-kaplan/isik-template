from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission, reading

from apps.common.api.refusals import SUPERUSERS_ONLY


class StaffReadSuperusersChange(SignedInPermission):
    """Staff read everybody's endpoints and deliveries; retrying or unparking somebody else's takes a superuser."""

    message = _("Only staff may see this, and only a superuser may change it.")
    code = SUPERUSERS_ONLY

    def allows(self, user, request, view):
        return user.is_superuser or (reading(request) and user.is_staff)
