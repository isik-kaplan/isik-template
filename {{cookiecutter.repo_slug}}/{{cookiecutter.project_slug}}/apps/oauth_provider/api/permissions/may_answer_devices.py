from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SWITCHED_OFF
from apps.users.site_decides import oauth_provider_mode


class MayAnswerDevices(SignedInPermission):
    """Anybody signed in, while the provider is on: each decides for their own account only."""

    message = _("No device signs anybody in here.")
    code = SWITCHED_OFF

    def allows(self, user, request, view):
        return oauth_provider_mode() != "off"
