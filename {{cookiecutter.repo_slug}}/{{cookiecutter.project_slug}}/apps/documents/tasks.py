"""A new version of a legal document, mailed to everybody who has an account when it is published."""

from celery import shared_task
from django.conf import settings
from django.db import transaction
from django.utils import timezone, translation
from django.utils.formats import date_format
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.common.language import saved_language
from apps.common.logging import NEW_LEGAL_VERSION_MAILED, log
from apps.documents.declarations import legal_document, legal_documents
from apps.documents.models.version_mailing import VersionMailing
from apps.notifications.kinds import NEW_LEGAL_VERSION
from apps.users.models.user import User
from apps.users.tasks.unverified import never_verified

from {{ cookiecutter.project_slug }}.celery_task import OnCommitTask


# A minute's worth for each version. Few enough that a sign-in code never waits long behind them in the queue.
AT_ONCE = 100


def _people(mailing):
    """Whoever is still to be mailed. An account made since agrees to what it is shown at signup, and an address
    nobody proved may be a stranger's."""
    people = User.objects.filter(is_active=True, created_at__lte=mailing.created_at)
    if mailing.last_user is not None:
        people = people.filter(pk__gt=mailing.last_user)
    return people.exclude(pk__in=never_verified().values("pk")).order_by("pk")


def _said_to(person, version):
    """What the mail says, in their own language: kept with the notice, so nothing changes it later."""
    ahead = version.effective_at is not None and version.effective_at > timezone.now()
    with translation.override(saved_language(person) or settings.LANGUAGE_CODE):
        return {
            "user": str(person.pk),
            "title": str(legal_document(version.document.key).title),
            "label": version.label,
            "note": version.note.strip(),
            "in_force_from": date_format(timezone.localtime(version.effective_at)) if ahead else None,
            "page": version.page,
        }


@transaction.atomic
def _mail_a_batch(pk):
    # Skipped while another run holds it: that one is mailing this very batch.
    mailing = VersionMailing.objects.select_for_update(skip_locked=True).filter(pk=pk, finished_at__isnull=True).first()
    if mailing is None:
        return 0
    version = mailing.version
    people = list(_people(mailing)[:AT_ONCE])
    for person in people:
        raise_notice(NEW_LEGAL_VERSION, snapshot=_said_to(person, version))
    finished = len(people) < AT_ONCE
    mailing.last_user = None if finished else people[-1].pk
    mailing.finished_at = timezone.now() if finished else None
    mailing.save()
    log(
        NEW_LEGAL_VERSION_MAILED,
        document=version.document.key,
        label=version.label,
        people=len(people),
        finished=finished,
    )
    return len(people)


@shared_task(name="mail_new_legal_versions", base=OnCommitTask)
def mail_new_legal_versions():
    """The next batch for each version still being mailed. Its notices are then delivered one by one, each retried
    on its own."""
    if not settings.LEGAL_DOCUMENTS_ENABLED:
        return NOTHING_DONE
    # One taken out of the declarations has no page to link to.
    declared = [document.slug for document in legal_documents()]
    waiting = VersionMailing.objects.filter(finished_at__isnull=True, version__document__key__in=declared)
    pks = list(waiting.order_by("pk").values_list("pk", flat=True))
    return sum(_mail_a_batch(pk) for pk in pks) or NOTHING_DONE
