{% if cookiecutter.webhooks == "users" -%}
from django.contrib.auth import get_user_model
from django.utils.translation import gettext as _
from isik.django.apps.features.drf import HasFeature
{% endif -%}
from isik.django.apps.notifications import drf
{%- if cookiecutter.webhooks == "users" %}
from isik.django.drf.error_handling import refusal
{%- endif %}

from apps.common.api.reauthentication import ProvesWhoTheyAre
{%- if cookiecutter.webhooks == "users" %}
from apps.features.declarations import WEBHOOKS
{%- endif %}
{%- if cookiecutter.webhooks == "staff" %}
from apps.notifications.api.deployment import DeploymentEndpoints
{%- endif %}
from apps.notifications.api.webhooks_switch import WhileWebhooksAreOn
{%- if cookiecutter.webhooks == "users" %}
from apps.notifications.models import WebhookLimits
{%- endif %}


class EndpointViewSet(WhileWebhooksAreOn, {% if cookiecutter.webhooks == "staff" %}DeploymentEndpoints, {% endif %}ProvesWhoTheyAre, drf.EndpointViewSet):
{%- if cookiecutter.webhooks == "staff" %}
    """The deployment's webhook endpoints, for staff: each is sent the notices of the kinds it wants, signed with its
    secret, which is shown once."""
{%- else %}
    """The signed-in person's webhook endpoints: each is sent their notices of the kinds it wants, signed with its
    secret, which is shown once."""
{%- endif %}

    endpoint = "endpoints"
    reauthentication_acts = {"create": None, "update": None, "partial_update": None, "rotate_secret": None}
{%- if cookiecutter.webhooks == "users" %}
    owner_field = "owner"

    def get_permissions(self):
        # Registering one needs the feature; the ones somebody already has stay theirs to read and delete.
        if self.action == "create":
            return [*super().get_permissions(), HasFeature(WEBHOOKS)()]
        return super().get_permissions()

    def perform_create(self, serializer):
        # The owner's row is the lock, so two registrations at once can't both fit under the limit.
        owner = get_user_model()._default_manager.select_for_update().get(pk=self.request.user.pk)
        if self.owned_endpoints().count() >= WebhookLimits.for_holder(owner)["endpoints"]:
            raise refusal(_("You have as many webhook endpoints as you may."), code="endpoint_limit_reached")
        super().perform_create(serializer)
{%- endif %}
