"""What this project adds to isik's account deletion: tokens revoked on asking, a cancel on signing in, the
notices, and the audit trail. Signals, so every way of signing in cancels a deletion."""

from allauth.usersessions.models import UserSession
from django.contrib.auth.signals import user_logged_in
from django.db import transaction
from django.dispatch import receiver
from isik.django.apps.accounts.deletion import cancel_pending_deletion, delete_account
from isik.django.apps.accounts.signals import account_deleted, account_deletion_cancelled, account_deletion_requested
from isik.django.apps.notifications.kinds import raise_notice

from apps.common.logging import (
    ACCOUNT_DELETED,
    ACCOUNT_DELETED_BY_STAFF,
    ACCOUNT_DELETED_FOR_INACTIVITY,
    ACCOUNT_DELETION_CANCELLED,
    ACCOUNT_DELETION_REQUESTED,
    TOO_YOUNG_TURNED_AWAY,
    audit,
    log,
)
from apps.notifications.kinds import DELETION_CANCELLED, DELETION_SCHEDULED
{%- if cookiecutter.oauth_provider != "excluded" %}
from apps.oauth_provider.services import revoke_every_token_of
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
from apps.tokens.models.personal_access_token import PersonalAccessToken
{%- endif %}
from apps.users.deletion import UNTOLD


def revoke_every_token(user):
    """Ending the sessions leaves a token working, and a token can't sign in to cancel: each goes for good."""
{%- if cookiecutter.personal_access_tokens != "excluded" %}
    PersonalAccessToken.objects.filter(user=user).delete()
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
    revoke_every_token_of(user)
{%- endif %}


@transaction.atomic
def delete_by_staff(person, *, staff):
    """Staff deleting `person`'s account now, as ACCOUNTS__DELETION says. No grace period: nobody is there to
    change their mind by signing in."""
    revoke_every_token(person)
    audit(ACCOUNT_DELETED_BY_STAFF, user=str(person.pk), staff=str(staff.pk))
    delete_account(person)


@transaction.atomic
def delete_for_inactivity(person):
    revoke_every_token(person)
    audit(ACCOUNT_DELETED_FOR_INACTIVITY, user=str(person.pk), last_used_on=person.last_used_on.isoformat())
    delete_account(person)


@transaction.atomic
def delete_too_young(person):
    """Everything of somebody too young, with every session, which holds their address too. No mail, and no line that
    says why."""
    for session in UserSession.objects.filter(user=person):
        session.end()
    revoke_every_token(person)
    setattr(person, UNTOLD, True)
    delete_account(person)
    log(TOO_YOUNG_TURNED_AWAY)


@receiver(account_deletion_requested)
def deletion_requested(sender, user, deletes_at, **kwargs):
    revoke_every_token(user)
    audit(ACCOUNT_DELETION_REQUESTED, user=str(user.pk), deletes_at=deletes_at.isoformat())
    raise_notice(DELETION_SCHEDULED, snapshot={"user": str(user.pk), "date": deletes_at.date().isoformat()})


@receiver(user_logged_in)
def cancel_on_sign_in(sender, user, **kwargs):
    cancel_pending_deletion(user)


@receiver(account_deletion_cancelled)
def deletion_cancelled(sender, user, **kwargs):
    audit(ACCOUNT_DELETION_CANCELLED, user=str(user.pk))
    raise_notice(DELETION_CANCELLED, snapshot={"user": str(user.pk)})


@receiver(account_deleted)
def deleted(sender, user_id, **kwargs):
    audit(ACCOUNT_DELETED, user=str(user_id))
