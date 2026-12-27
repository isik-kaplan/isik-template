"""An account nobody uses: its person is warned once by mail, and it is deleted only a full warning after that mail
really went out, with no use in between."""

from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from django.conf import settings as project
from django.core import mail
from django.utils import timezone
from isik.django.apps.notifications.choices import DeliveryState
from isik.django.apps.notifications.kinds import rendered, text_of
from isik.django.apps.tasks.declarations import NOTHING_DONE
from isik.django.scheduling import StaffMay, beat_schedule, declared_tasks

{% if cookiecutter.billing != "excluded" -%}
from apps.billing.models import Subscription
{% endif -%}
from apps.common.links import api_path
from apps.notifications.models import Delivery, Notice
from apps.users.last_use import record_use
from apps.users.models.site_settings import SiteSettings
from apps.users.models.user import User
from apps.users.tasks.inactive_accounts import (
    delete_inactive_account,
    sweep_inactive_accounts,
    warn_inactive_account,
)
from conftest import declare_switched_tasks, deliver_waiting_notices


AFTER, WARNING = 400, 20


@pytest.fixture(autouse=True)
def _on(settings):
    settings.DELETE_INACTIVE, settings.INACTIVE_AFTER_DAYS, settings.INACTIVE_WARNING_DAYS = True, AFTER, WARNING


@pytest.fixture
def sweep(monkeypatch):
    """The daily run `days` from today, and the workers after it."""

    def run(days=0, deliver=True):
        monkeypatch.setattr(
            "apps.users.tasks.inactive_accounts.timezone",
            SimpleNamespace(localdate=lambda: timezone.localdate() + timedelta(days=days)),
        )
        came_of_it = sweep_inactive_accounts()
        if deliver:
            deliver_waiting_notices()
        return came_of_it

    return run


def _unused(days, email="bob@example.test", **fields):
    person = User.objects.create_user(email=email, **fields)
    User.objects.filter(pk=person.pk).update(last_used_on=timezone.localdate() - timedelta(days=days))
    person.refresh_from_db()
    return person


def _warnings():
    return Notice.objects.filter(kind__name="inactivity_warning")


def _exists(person):
    return User.objects.filter(pk=person.pk, email=person.email).exists()


@pytest.mark.django_db
def test_they_are_warned_on_the_day_and_not_the_day_before(sweep):
    due = _unused(AFTER - WARNING)
    _unused(AFTER - WARNING - 1, "carol@example.test")

    sweep()

    goes_on = (timezone.localdate() + timedelta(days=WARNING)).isoformat()
    (notice,) = _warnings()
    assert notice.snapshot == {"user": str(due.pk), "date": goes_on}
    due.refresh_from_db()
    assert due.inactivity_warning == notice.pk
    (sent,) = mail.outbox
    assert (sent.to, sent.subject) == ([due.email], "Your unused account will be deleted")
    for body in (sent.body, sent.alternatives[0][0]):
        assert (
            f"Your {project.PROJECT_NAME} account has not been used for a long time. It will be deleted on {goes_on}."
            in body
        )
        assert "Want to keep it? Sign in or use the app before then, and your account stays as it is." in body
    said = rendered(text_of("inactivity_warning").message, notice.snapshot, None)
    assert said == f"Your unused account will be deleted on {goes_on}. Use it before then to keep it."


@pytest.mark.django_db
def test_they_are_warned_once_and_deleted_on_the_day_it_said(sweep, audited, logged):
    person = _unused(AFTER - WARNING)
    last_used_on = person.last_used_on.isoformat()

    sweep()
    sweep(1)
    sweep(WARNING - 1)
    assert _exists(person)
    assert _warnings().count() == 1

    sweep(WARNING)
    assert not _exists(person)

    assert [line for line in audited if line["event"] == "accounts.deleted_for_inactivity"][0].items() >= {
        "user": str(person.pk),
        "last_used_on": last_used_on,
    }.items()
    assert [line["event"] for line in audited] == ["accounts.deleted_for_inactivity", "accounts.deleted"]
    assert [sent.subject for sent in mail.outbox] == ["Your unused account will be deleted", "Your account is deleted"]
    assert [(line["deleting"], line["warning"]) for line in logged if line["event"] == "accounts.inactive_swept"] == [
        (0, 1),
        (0, 0),
        (0, 0),
        (1, 0),
    ]


@pytest.mark.django_db
def test_it_is_written_in_their_language(sweep, a_second_language):
    _unused(AFTER, language="tr")
    languages = []

    def render(name, context):
        from django.utils import translation

        languages.append(translation.get_language())
        return name

    with patch("isik.django.apps.notifications.channels.email.plain", side_effect=render):
        sweep()

    assert set(languages) == {"tr"}


@pytest.mark.django_db
def test_nobody_first_found_after_the_time_is_deleted_without_the_full_warning(sweep):
    person = _unused(AFTER * 3)

    sweep()
    sweep(WARNING - 1)
    assert _exists(person)

    sweep(WARNING)
    assert not _exists(person)


@pytest.mark.django_db
def test_use_after_the_warning_calls_it_off_and_a_later_spell_is_warned_afresh(sweep):
    person = _unused(AFTER)
    sweep()

    record_use(person)
    sweep(WARNING)
    assert _exists(person)
    assert _warnings().count() == 1

    sweep(AFTER)
    assert _exists(person)
    assert _warnings().count() == 2


@pytest.mark.django_db
@pytest.mark.parametrize("state", [None, DeliveryState.PENDING, DeliveryState.SENDING, DeliveryState.ABANDONED])
def test_a_warning_that_never_went_out_deletes_nobody_and_is_not_repeated(sweep, state):
    person = _unused(AFTER)
    sweep(deliver=state is not None)
    # Its time is left as it was: the state alone says it was not sent.
    assert Delivery.objects.update(state=state or "") == (state is not None)

    sweep(WARNING, deliver=False)

    assert _exists(person)
    assert _warnings().count() == 1


@pytest.mark.django_db
def test_one_sent_late_still_leaves_the_full_time(sweep):
    person = _unused(AFTER)
    sweep()
    Delivery.objects.update(sent_at=timezone.now() + timedelta(days=5))

    sweep(WARNING + 4)
    assert _exists(person)

    sweep(WARNING + 5)
    assert not _exists(person)


@pytest.mark.django_db
def test_a_warning_on_another_channel_is_not_the_mail(sweep):
    person = _unused(AFTER)
    sweep()
    Delivery.objects.update(channel="inbox")

    sweep(WARNING)

    assert _exists(person)


@pytest.mark.django_db
def test_a_warning_shortened_since_keeps_the_day_it_said(sweep, settings):
    person = _unused(AFTER)
    sweep()
    settings.INACTIVE_WARNING_DAYS = 7

    sweep(WARNING - 1)
    assert _exists(person)

    sweep(WARNING)
    assert not _exists(person)


@pytest.mark.django_db
def test_days_lengthened_since_the_warning_are_waited_for(sweep, settings):
    person = _unused(AFTER - WARNING)
    sweep()
    settings.INACTIVE_AFTER_DAYS = AFTER + 1

    sweep(WARNING)
    assert _exists(person)

    sweep(WARNING + 1)
    assert not _exists(person)


@pytest.mark.django_db
def test_a_warning_whose_notice_was_pruned_is_given_again(sweep):
    person = _unused(AFTER)
    User.objects.filter(pk=person.pk).update(inactivity_warning="01920000-0000-7000-8000-000000000000")

    sweep()

    person.refresh_from_db()
    assert person.inactivity_warning == _warnings().get().pk


@pytest.mark.django_db
@pytest.mark.parametrize(
    "fields",
    [{"is_staff": True}, {"is_superuser": True}, {"is_active": False}, {"deletes_at": timezone.now()}],
    ids=["staff", "superuser", "deactivated", "already-scheduled"],
)
def test_who_is_never_warned_nor_deleted(sweep, fields):
    kept = _unused(AFTER, "kept@example.test", **fields)
    became = _unused(AFTER, "became@example.test")

    sweep()
    assert _warnings().get().snapshot["user"] == str(became.pk)
    User.objects.filter(pk=became.pk).update(**fields)
    sweep(WARNING)

    assert _exists(kept)
    assert _exists(became)
{%- if cookiecutter.billing != "excluded" %}


@pytest.mark.django_db
@pytest.mark.usefixtures("billing_off")
@pytest.mark.parametrize("renews", [True, False])
# With no end, it was bought for good.
@pytest.mark.parametrize("left", [timedelta(days=1), None])
def test_nobody_with_paid_time_left_is_warned_nor_deleted_whatever_the_switch_says(sweep, renews, left):
    person = _unused(AFTER)
    now = timezone.now()
    ends = left and now + left
    subscription = Subscription.objects.create(
        holder=person,
        reference="transaction-1",
        product="pro",
        renews=renews,
        in_trial=False,
        billing_issue=False,
        expires_at=ends,
        last_event_at=now,
    )

    # Theirs alone: it keeps nobody else's account.
    other = _unused(AFTER, "carol@example.test")

    sweep()
    assert [notice.snapshot["user"] for notice in _warnings()] == [str(other.pk)]

    Subscription.objects.filter(pk=subscription.pk).update(expires_at=now - timedelta(days=1))
    sweep()
    assert _warnings().filter(snapshot__user=str(person.pk)).count() == 1

    Subscription.objects.filter(pk=subscription.pk).update(expires_at=ends)
    sweep(WARNING)
    assert _exists(person)
{%- endif %}


@pytest.mark.django_db
def test_the_run_says_how_many_it_warns_and_deletes(sweep, logged):
    for name in ("bob", "carol", "dave"):
        _unused(AFTER, f"{name}@example.test")

    assert sweep() == {"deleting": 0, "warning": 3}
    assert sweep(WARNING) == {"deleting": 3, "warning": 0}
    assert sweep(WARNING) is NOTHING_DONE

    swept = [(line["deleting"], line["warning"]) for line in logged if line["event"] == "accounts.inactive_swept"]
    assert swept == [(0, 3), (3, 0), (0, 0)]


@pytest.mark.django_db
def test_switched_off_nobody_is_warned_or_deleted_and_old_warnings_count_for_nothing(sweep, settings, logged):
    warned = _unused(AFTER)
    sweep()
    settings.DELETE_INACTIVE = False
    _unused(AFTER, "carol@example.test")

    sweep(WARNING)
    assert _exists(warned)
    assert _warnings().count() == 1
    assert [line["event"] for line in logged].count("accounts.inactive_swept") == 1

    settings.DELETE_INACTIVE = True
    sweep(WARNING)
    assert _exists(warned)
    assert _warnings().filter(snapshot__user=str(warned.pk)).count() == 2


@pytest.mark.django_db
def test_what_was_queued_before_it_was_switched_off_does_nothing(sweep, settings, monkeypatch):
    warned = _unused(AFTER)
    waiting = _unused(AFTER, "carol@example.test")
    sweep()
    User.objects.filter(pk=waiting.pk).update(inactivity_warning=None)
    sweep_day = timezone.localdate() + timedelta(days=WARNING)
    monkeypatch.setattr("apps.users.tasks.inactive_accounts.timezone", SimpleNamespace(localdate=lambda: sweep_day))
    settings.DELETE_INACTIVE = False

    delete_inactive_account(str(warned.pk))
    warn_inactive_account(str(waiting.pk))

    assert _exists(warned)
    assert _warnings().count() == 2


@pytest.mark.django_db
def test_somebody_who_used_it_while_their_turn_was_queued_is_left_alone(sweep):
    person = _unused(AFTER)
    sweep()
    record_use(person)

    delete_inactive_account(str(person.pk))
    warn_inactive_account(str(person.pk))

    assert _exists(person)
    assert _warnings().count() == 1


@pytest.mark.django_db
def test_each_is_deleted_in_a_task_of_their_own_so_one_failing_stops_nobody_else(sweep):
    first, second = _unused(AFTER), _unused(AFTER, "carol@example.test")
    sweep()

    with patch("apps.users.tasks.inactive_accounts.delete_inactive_account.delay") as queued:
        sweep(WARNING)

    assert sorted(call.args for call in queued.call_args_list) == sorted([(str(first.pk),), (str(second.pk),)])


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("decided_by", "delete_inactive", "kept"), [("site", False, False), ("site", True, True), (True, False, True)]
)
def test_staff_switching_it_off_forgets_the_warnings_at_once(sweep, settings, decided_by, delete_inactive, kept):
    person = _unused(AFTER)
    sweep()
    settings.DELETE_INACTIVE = decided_by

    SiteSettings.objects.create(delete_inactive=delete_inactive)

    person.refresh_from_db()
    assert (person.inactivity_warning is not None) is kept


@pytest.mark.django_db
@pytest.mark.parametrize("on", [True, False])
def test_people_see_the_warning_among_their_notifications_only_while_it_is_on(client, signed_in, settings, on):
    settings.DELETE_INACTIVE = on

    kinds = client.get(api_path("notifications:kinds-list")).json()

    assert ("inactivity_warning" in str(kinds)) is on


def test_it_runs_daily_even_while_off_so_that_old_warnings_are_forgotten(monkeypatch, settings):
    settings.DELETE_INACTIVE = False
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

    entry = beat_schedule()["sweep_inactive_accounts"]
    task = declared_tasks()["sweep_inactive_accounts"]

    assert (entry["task"], entry["schedule"].hour, entry["schedule"].minute) == (
        sweep_inactive_accounts.name,
        {4},
        {0},
    )
    assert task.staff_may == StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE
    assert (str(task.title), str(task.description)) == (
        "Delete unused accounts",
        "Warns people whose account has not been used for a long time, and deletes it if they still don't use it. "
        "Does nothing while deleting unused accounts is off.",
    )
