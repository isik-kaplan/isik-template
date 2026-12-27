from datetime import timedelta

from allauth.account import app_settings
from allauth.account.models import EmailAddress
from celery import shared_task
from django.db.models import Exists, OuterRef
from django.utils.timezone import now
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.logging import UNVERIFIED_ACCOUNTS_REMOVED, audit
from apps.users.models.user import User

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


def never_verified():
    """Signups that never proved their address, so nobody knows it is theirs.

    Staff and superusers are made rather than signed up, and an account that has signed in at all is somebody's,
    whatever its addresses say.
    """
    proven = EmailAddress.objects.filter(user=OuterRef("pk"), verified=True)
    return User.objects.filter(last_login__isnull=True, is_staff=False, is_superuser=False).exclude(Exists(proven))


def unverified_accounts(at):
    """Those whose link has expired: verification is mandatory, so none could ever sign in, and a later genuine signup
    for the same mailbox would collide with the address they hold."""
    return never_verified().filter(created_at__lt=at - timedelta(days=app_settings.EMAIL_CONFIRMATION_EXPIRE_DAYS))


@shared_task(name="remove_unverified_accounts", base=OnCommitTask)
def remove_unverified_accounts():
    # Counted by model: the total delete() returns includes every row that cascaded with them.
    _, deleted = unverified_accounts(now()).delete()
    removed = deleted.get(User._meta.label, 0)
    audit(UNVERIFIED_ACCOUNTS_REMOVED, removed=removed)
    return removed or NOTHING_DONE
