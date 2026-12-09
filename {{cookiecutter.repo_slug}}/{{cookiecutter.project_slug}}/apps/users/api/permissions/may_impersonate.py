from django.conf import settings
from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.users.permissions import Permission


class MayImpersonate(SignedInPermission):
    """Holders of users:impersonate:user, while IMPERSONATION__ENABLED is on. Whom they may sign in as is the
    view's to check (apps.users.impersonation.refusal)."""

    message = _("You may not sign in as somebody else.")

    def allows(self, user, request, view):
        return settings.IMPERSONATION_ENABLED and user.has_perm(Permission.USERS_IMPERSONATE_USER)
