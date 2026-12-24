from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.users.permissions import Permission


class MaySeeStoreEvents(SignedInPermission):
    """Holders of billing:view:store_event. Being staff isn't enough: a purchase says who pays, and for what."""

    message = _("You cannot see what the stores sent.")

    def allows(self, user, request, view):
        return user.has_perm(Permission.BILLING_VIEW_STORE_EVENT)
