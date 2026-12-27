from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MayRetryStoreEvents(HoldersOnly):
    """Holders of billing:retry:store_event: handling an event grants and revokes features."""

    permission = Permission.BILLING_RETRY_STORE_EVENT
    message = _("You cannot retry a store event.")
