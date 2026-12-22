from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.users.site_decides import oauth_provider_mode


class MayReviewApplications(SignedInPermission):
    """Superusers, while the provider is on: approving widens what an application may ask everybody for."""

    message = _("Only a superuser reviews applications.")

    def allows(self, user, request, view):
        return oauth_provider_mode() != "off" and user.is_superuser
