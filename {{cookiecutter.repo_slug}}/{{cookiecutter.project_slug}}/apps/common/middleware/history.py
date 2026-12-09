from isik.django.apps.common.middleware import HistoryContextMiddleware as _HistoryContextMiddleware

from apps.users.impersonation import impersonator_pk


class HistoryContextMiddleware(_HistoryContextMiddleware):
    """isik's history context, which also names whoever really acted: while support is signed in as somebody,
    `impersonator` is the staff member. `user` stays the account acted as, which pghistory resets it to whenever
    the request's user is set."""

    def get_context(self, request):
        context = super().get_context(request)
        real = impersonator_pk(request)
        if real is not None:
            context["impersonator"] = real
        return context
