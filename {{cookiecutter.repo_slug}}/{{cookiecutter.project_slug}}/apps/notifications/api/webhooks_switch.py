from django.conf import settings
from rest_framework.exceptions import NotFound


class WhileWebhooksAreOn:
    """Not found while WEBHOOKS__ENABLED is off, decided per request so switching it never changes the routing."""

    def initial(self, request, *args, **kwargs):
        if not settings.WEBHOOKS_ENABLED:
            raise NotFound()
        super().initial(request, *args, **kwargs)
