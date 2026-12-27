from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SUPERUSERS_ONLY


class MayReviewApplications(SignedInPermission):
    """Superusers: approving widens what an application may ask everybody for."""

    message = _("Only a superuser reviews applications.")
    code = SUPERUSERS_ONLY

    def allows(self, user, request, view):
        return user.is_superuser
