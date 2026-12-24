from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.users.permissions import Permission


class MayRetryStoreEvents(SignedInPermission):
    """Holders of billing:retry:store_event: handling an event grants and revokes features."""

    message = _("You cannot retry a store event.")

    def allows(self, user, request, view):
        return user.has_perm(Permission.BILLING_RETRY_STORE_EVENT)
