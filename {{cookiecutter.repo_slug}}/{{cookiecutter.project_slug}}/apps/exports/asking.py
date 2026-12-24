"""Asking for an export, by the person or by staff for them, and which ones their page shows."""

from django.db.models import Max, Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from isik.django.apps.exports.bases import UNDER_WAY, ExportStatus
from isik.django.apps.exports.exporting import ExportRefused, request_export
from isik.django.drf.error_handling import refusal

from apps.common.logging import DATA_EXPORT_REQUESTED, DATA_EXPORT_REQUESTED_BY_STAFF, audit
from apps.exports.models import DataExport
from apps.exports.periods import every
from apps.users.site_decides import data_export


REFUSALS = {
    "in_progress": _("A copy is being prepared already."),
    "too_soon": _("A copy was made not long ago. Ask again later."),
}


def _refused(reason, retry_at=None):
    return refusal(REFUSALS[reason], code=reason, retry_at=retry_at)


def shown_to(person):
    """Newest first: what is being prepared, what can still be downloaded, and their own last one if it failed. While
    the switch is off, only what staff asked for."""
    exports = DataExport.objects.filter(user=person)
    last_own = exports.filter(by_staff=False).order_by("-created_at").values("pk")[:1]
    shown = exports.filter(
        Q(status__in=UNDER_WAY)
        | Q(status=ExportStatus.READY, expires_at__gt=timezone.now())
        | Q(status=ExportStatus.FAILED, pk__in=last_own)
    )
    if not data_export():
        shown = shown.filter(by_staff=True)
    return shown.order_by("-created_at")


def next_at(person, *, by_staff):
    """When the next may be asked for, or None for now. Theirs and staff's count apart, and a failed one never does."""
    counted = DataExport.objects.filter(user=person, by_staff=by_staff).exclude(status=ExportStatus.FAILED)
    last = counted.aggregate(last=Max("created_at"))["last"]
    at = None if last is None else last + every()
    return at if at is not None and at > timezone.now() else None


def refuse_if_not_now(person, *, by_staff):
    """The refusal asking would meet, said before anybody proves who they are for nothing."""
    if DataExport.objects.filter(user=person, status__in=UNDER_WAY).exists():
        raise _refused("in_progress")
    at = next_at(person, by_staff=by_staff)
    if at is not None:
        raise _refused("too_soon", at)


def ask(person, *, staff=None):
    try:
        export = request_export(person, asked_by=staff)
    except ExportRefused as refused:
        # Another request asked between the look and this.
        raise _refused(refused.reason, refused.retry_at) from None
    if staff is None:
        audit(DATA_EXPORT_REQUESTED, user=str(person.pk))
    else:
        audit(DATA_EXPORT_REQUESTED_BY_STAFF, user=str(person.pk), staff=str(staff.pk))
    return export
