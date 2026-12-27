from django.utils.translation import gettext_lazy as _
from isik.django.drf.permissions import SignedInPermission

from apps.common.api.refusals import SWITCHED_OFF
{% if cookiecutter.impersonation != "excluded" -%}
from apps.users.impersonation import impersonator_pk
{% endif -%}
from apps.users.site_decides import offline


class OfflineOn(SignedInPermission):
    """While working offline is on (OFFLINE__ENABLED, or the site settings)
{%- if cookiecutter.impersonation != "excluded" %}, and never for support signed in as
    somebody: the copy would stay on support's device{% endif %}."""

    message = _("Working offline is switched off here.")
    code = SWITCHED_OFF

    def allows(self, user, request, view):
        return offline(){% if cookiecutter.impersonation != "excluded" %} and impersonator_pk(request) is None{% endif %}
