from django.utils.translation import gettext_lazy as _

from apps.users.api.permissions.holders_only import HoldersOnly
from apps.users.permissions import Permission


class MayImpersonate(HoldersOnly):
    """Holders of users:impersonate:user. Whom they may sign in as is the view's to check
    (apps.users.impersonation.refusal)."""

    permission = Permission.USERS_IMPERSONATE_USER
    message = _("You may not sign in as somebody else.")
