from isik.django.apps.common.middleware import Middleware

from apps.common.time_zones import read_in, said_by, zone_named


class ReaderZoneMiddleware(Middleware):
    """The device's time zone, for what asks for whole days: a day somebody picks is one of theirs."""

    def __call__(self, request):
        read_in(zone_named(said_by(request)))
        try:
            return self.get_response(request)
        finally:
            read_in(None)
