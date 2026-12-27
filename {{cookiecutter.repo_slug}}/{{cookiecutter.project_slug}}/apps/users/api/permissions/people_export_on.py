from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SWITCHED_OFF
from apps.users import site_decides


class PeopleExportOn(SignedInPermission):
    """While people may be exported at all (PEOPLE_EXPORT__ENABLED)."""

    message = _("Exporting people is switched off here.")
    code = SWITCHED_OFF

    def allows(self, user, request, view):
        return site_decides.people_export()
