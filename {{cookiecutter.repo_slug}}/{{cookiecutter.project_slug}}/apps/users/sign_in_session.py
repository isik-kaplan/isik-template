"""Which session a request is signed in by."""

from django.contrib.sessions.backends.base import SessionBase


def session_of(request):
    """The app's, whose token DRF leaves in `request.auth`, or the browser's: `request.session` is an empty one for
    the app, so a check that reads it alone finds neither its proof nor who from support is behind it."""
    auth = getattr(request, "auth", None)
    return auth if isinstance(auth, SessionBase) else getattr(request, "session", None)
