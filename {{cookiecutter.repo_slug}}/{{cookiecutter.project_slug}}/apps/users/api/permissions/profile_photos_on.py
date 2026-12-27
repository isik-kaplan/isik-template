from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SWITCHED_OFF
from apps.users.site_decides import profile_photo


class ProfilePhotosOn(SignedInPermission):
    """While profile photos are on (ACCOUNTS__PROFILE_PHOTO, or the site settings): off, nobody changes one."""

    message = _("Profile photos are switched off here.")
    code = SWITCHED_OFF

    def allows(self, user, request, view):
        return profile_photo()
