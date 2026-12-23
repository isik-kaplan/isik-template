"""The mobile app's sessions last ACCOUNTS__APP_SESSION_DAYS of not being used; a browser's keep SESSION_COOKIE_AGE."""

import time

from allauth.headless.tokens.strategies.sessions import SessionTokenStrategy

from apps.users import site_decides


# "Until they sign out": Django has no session without an expiry.
UNTIL_SIGNED_OUT_DAYS = 3650
RENEWED_AT_KEY = "app_session_renewed_at"


def lifetime_seconds():
    return (site_decides.app_session_days() or UNTIL_SIGNED_OUT_DAYS) * 86_400


def renew(session):
    session.set_expiry(lifetime_seconds())
    session[RENEWED_AT_KEY] = int(time.time())


class AppSessionTokenStrategy(SessionTokenStrategy):
    """Sets the app's lifetime when its session is made, and renews it once half has passed in use: a write per half
    lifetime rather than one per request."""

    def create_session_token(self, request):
        renew(request.session)
        return super().create_session_token(request)

    def lookup_session(self, session_token):
        session = super().lookup_session(session_token)
        # A session from before this has no mark, so it takes the lifetime at once.
        if session is not None and time.time() - session.get(RENEWED_AT_KEY, 0) > lifetime_seconds() / 2:
            renew(session)
            session.save()
        return session
