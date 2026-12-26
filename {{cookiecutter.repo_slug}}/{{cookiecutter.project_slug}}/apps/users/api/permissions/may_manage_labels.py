from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission
from rest_framework.permissions import SAFE_METHODS

from apps.users.permissions import Permission


class MayManageLabels(SignedInPermission):
    """Whoever reads every account reads the labels; whoever manages accounts changes them."""

    message = _("You cannot change labels.")

    def allows(self, user, request, view):
        if request.method in SAFE_METHODS:
            return user.may_see_every_account
        return user.has_perm(Permission.USERS_MANAGE_USER)
