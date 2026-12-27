from django.utils.translation import gettext_lazy as _
from rest_framework.permissions import BasePermission

from apps.common.api.refusals import SWITCHED_OFF
from apps.oauth_provider.registration import may_register_applications


class MayRegisterApplications(BasePermission):
    message = _("You cannot register applications here.")
    code = SWITCHED_OFF

    def has_permission(self, request, view):
        return may_register_applications(request.user)
