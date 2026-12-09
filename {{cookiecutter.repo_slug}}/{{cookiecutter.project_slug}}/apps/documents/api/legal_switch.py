from django.conf import settings
from rest_framework.exceptions import NotFound


class WhileLegalDocumentsAreOn:
    """Not found while LEGAL_DOCUMENTS__ENABLED is off (always, with none chosen), decided per request so switching
    it never changes the routing."""

    def initial(self, request, *args, **kwargs):
        if not settings.LEGAL_DOCUMENTS_ENABLED:
            raise NotFound()
        super().initial(request, *args, **kwargs)
