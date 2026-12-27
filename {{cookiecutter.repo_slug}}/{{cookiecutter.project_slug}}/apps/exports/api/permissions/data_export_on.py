from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SWITCHED_OFF
from apps.users.site_decides import data_export


class DataExportOn(SignedInPermission):
    """While people may download their own data (DATA_EXPORT__ENABLED, or the site settings)."""

    message = _("Downloading your data is switched off here.")
    code = SWITCHED_OFF

    def allows(self, user, request, view):
        return data_export()
