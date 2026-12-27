from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SWITCHED_OFF
from apps.users.site_decides import self_deletion


class SelfDeletionOn(SignedInPermission):
    """While self-deletion is on (ACCOUNTS__SELF_DELETION, or the site settings): off, nobody asks for their own
    account to be deleted."""

    message = _("Deleting your own account is switched off here.")
    code = SWITCHED_OFF

    def allows(self, user, request, view):
        return self_deletion()
