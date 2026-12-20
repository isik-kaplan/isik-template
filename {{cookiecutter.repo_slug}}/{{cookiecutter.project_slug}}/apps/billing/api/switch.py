from functools import wraps

from django.conf import settings
from django.http import Http404
from rest_framework.exceptions import NotFound


class WhileBillingIsOn:
    """Not found while BILLING__ENABLED is off, decided per request so switching it never changes the routing."""

    def initial(self, request, *args, **kwargs):
        if not settings.BILLING_ENABLED:
            raise NotFound()
        super().initial(request, *args, **kwargs)


def while_billing_is_on(view):
    """The same for a plain view: isik's webhook receiver."""

    @wraps(view)
    def switched(request, *args, **kwargs):
        if not settings.BILLING_ENABLED:
            raise Http404()
        return view(request, *args, **kwargs)

    return switched
