from django.conf import settings
from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SWITCHED_OFF


class ImpersonationOn(SignedInPermission):
    """While support may sign in as people at all (IMPERSONATION__ENABLED)."""

    message = _("Signing in as somebody else is switched off here.")
    code = SWITCHED_OFF

    def allows(self, user, request, view):
        return settings.IMPERSONATION_ENABLED
