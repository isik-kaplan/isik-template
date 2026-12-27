from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MaySeeStoreEvents(HoldersOnly):
    """Holders of billing:view:store_event. Being staff isn't enough: a purchase says who pays, and for what."""

    permission = Permission.BILLING_VIEW_STORE_EVENT
    message = _("You cannot see what the stores sent.")
