from django.conf import settings
from rest_framework.exceptions import NotFound


class WhileAttachmentsAreOn:
    """Not found while ATTACHMENTS__ENABLED is off, decided per request so switching it never changes the routing."""

    def initial(self, request, *args, **kwargs):
        if not settings.ATTACHMENTS_ENABLED:
            raise NotFound()
        super().initial(request, *args, **kwargs)
