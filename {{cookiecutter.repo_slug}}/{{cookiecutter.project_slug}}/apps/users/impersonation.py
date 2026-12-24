"""Support signing in as somebody, to see what they see, and back. The staff member's own session is kept under
the person's: the session holds who really signed in, so stopping returns them to themselves and every history row
written meanwhile names them (apps.common.middleware.history)."""

import pghistory
from django.conf import settings
from django.contrib.auth import BACKEND_SESSION_KEY, HASH_SESSION_KEY, SESSION_KEY, get_user_model
from django.contrib.auth.signals import user_logged_out
from django.dispatch import receiver
from django.middleware.csrf import rotate_token
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.common.logging import audit
from apps.common.logging.events import IMPERSONATION_STARTED, IMPERSONATION_STOPPED
from apps.users.names import label
from apps.users.permissions import Permission
from apps.users.sign_in_session import session_of


# Who really signed in, the record of this support session, and the staff member's own session data, kept aside
# while support is signed in as somebody.
IMPERSONATOR_SESSION_KEY = "impersonated_by"
SUPPORT_SESSION_KEY = "support_session"
STASH_SESSION_KEY = "impersonator_session"

# The code every act that asks for proof is refused with meanwhile: support can't prove they are the person, and
# shouldn't change their password, addresses, second factors, tokens or account anyway.
REFUSED_CODE = "impersonating"
REFUSED_MESSAGE = _("Not while signed in as somebody else for support.")

# Set beside the session cookie, so the web app knows to show its banner without asking on every page.
HINT_COOKIE = "impersonating"


def impersonator_pk(request):
    """The pk of whoever from support is signed in as `request.user`, or None."""
    session = session_of(request)
    return None if session is None else session.get(IMPERSONATOR_SESSION_KEY)


def refusal(actor, target):
    """Why `actor` may not sign in as `target`, or None. Nobody climbs: not into a superuser, not into somebody who
    could sign in as others themselves."""
    if not settings.IMPERSONATION_ENABLED:
        return _("Signing in as somebody else is switched off.")
    if not actor.has_perm(Permission.USERS_IMPERSONATE_USER):
        return _("You may not sign in as somebody else.")
    if target.pk == actor.pk:
        return _("You are already signed in as yourself.")
    if not target.is_active:
        return _("A deactivated account can't be signed in as.")
    if target.is_superuser or target.has_perm(Permission.USERS_IMPERSONATE_USER):
        return _("Nobody may sign in as a superuser, or as somebody who may sign in as others.")
    return None


def _become(request, user, backend, data):
    # A new key and nothing carried over but `data`, as a sign-in has: a proof the staff member gave, or allauth's
    # record of when they last signed in, is theirs and must not vouch for the person.
    request.session.flush()
    request.session.update(data)
    request.session[SESSION_KEY] = user._meta.pk.value_to_string(user)
    request.session[BACKEND_SESSION_KEY] = backend
    request.session[HASH_SESSION_KEY] = user.get_session_auth_hash()
    request.user = user
    rotate_token(request)


def start(request, target):
    """Signs the request's staff member in as `target`, keeping who they are. Not a sign-in of `target`'s: their
    last login, a deletion they asked for, and the login signal are left alone."""
    from allauth.usersessions.models import UserSession

    from apps.impersonation.models.support_session import SupportSession

    actor = request.user
    backend = request.session.get(BACKEND_SESSION_KEY, settings.AUTHENTICATION_BACKENDS[0])
    stash = dict(request.session.items())
    _become(request, target, backend, {IMPERSONATOR_SESSION_KEY: str(actor.pk), STASH_SESSION_KEY: stash})
    # The rest of this request is the staff member's doing too, though request.user is now the person.
    pghistory.context(impersonator=str(actor.pk))
    UserSession.objects.create_from_request(request)
    record = SupportSession.objects.create(
        user=target,
        impersonator=actor,
        impersonator_label=label(actor),
        user_session=UserSession.objects.get(session_key=request.session.session_key),
    )
    request.session[SUPPORT_SESSION_KEY] = str(record.pk)
    audit(IMPERSONATION_STARTED, user=str(target.pk), impersonator=str(actor.pk))
    return record


def _end(session, ended_at):
    from apps.impersonation.models.support_session import SupportSession

    SupportSession.objects.filter(pk=session.get(SUPPORT_SESSION_KEY), ended_at__isnull=True).update(ended_at=ended_at)


def stop(request):
    """Back to the staff member who signed in; None if the request wasn't support signed in as somebody."""
    from allauth.usersessions.models import UserSession

    real = get_user_model()._default_manager.filter(pk=impersonator_pk(request), is_active=True).first()
    if real is None:
        return None
    target = request.user
    _end(request.session, timezone.now())
    # The person's list shouldn't keep a session that is support's alone.
    UserSession.objects.filter(session_key=request.session.session_key).delete()
    stash = request.session.get(STASH_SESSION_KEY, {})
    _become(request, real, stash.get(BACKEND_SESSION_KEY, request.session[BACKEND_SESSION_KEY]), stash)
    pghistory.context(impersonator=None)
    UserSession.objects.create_from_request(request)
    audit(IMPERSONATION_STOPPED, user=str(target.pk), impersonator=str(real.pk))
    return target


@receiver(user_logged_out, dispatch_uid="apps.users.impersonation.signed_out")
def end_on_sign_out(sender, request, user, **kwargs):
    """Signing out while signed in as somebody ends the support session too."""
    if request is not None and impersonator_pk(request) is not None:
        _end(request.session, timezone.now())
