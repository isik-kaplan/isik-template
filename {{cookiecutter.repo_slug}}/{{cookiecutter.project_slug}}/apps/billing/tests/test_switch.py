"""The switch on its own: the URLs wrap with it once, at import, so only calling it here tests what it passes on."""

import pytest
from django.http import Http404
from rest_framework.exceptions import NotFound

from apps.billing.api.switch import WhileBillingIsOn, while_billing_is_on


class Recorded:
    def initial(self, request, *args, **kwargs):
        self.seen = (request, args, kwargs)


class Switched(WhileBillingIsOn, Recorded):
    pass


def test_while_on_a_view_gets_exactly_what_it_was_called_with(settings):
    settings.BILLING_ENABLED = True
    switched = while_billing_is_on(lambda request, *args, **kwargs: (request, args, kwargs))

    assert switched("request", "a", b=1) == ("request", ("a",), {"b": 1})

    viewset = Switched()
    viewset.initial("request", "a", b=1)
    assert viewset.seen == ("request", ("a",), {"b": 1})


def test_while_off_neither_is_reached(settings):
    settings.BILLING_ENABLED = False

    with pytest.raises(Http404):
        while_billing_is_on(lambda request: pytest.fail("reached"))("request")
    with pytest.raises(NotFound):
        Switched().initial("request")
