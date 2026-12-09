from django.conf import settings
from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission


class SelfDeletionOn(SignedInPermission):
    """While ACCOUNTS__SELF_DELETION is on: off, nobody asks for their own account to be deleted."""

    message = _("Deleting your own account is switched off here.")

    def allows(self, user, request, view):
        return settings.ACCOUNT_SELF_DELETION
