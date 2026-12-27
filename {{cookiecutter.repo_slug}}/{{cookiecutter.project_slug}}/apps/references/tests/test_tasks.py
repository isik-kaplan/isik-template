from isik.django.apps.tasks.declarations import NOTHING_DONE
from isik.django.scheduling import Source, StaffMay, declared_tasks

from apps.references import tasks
from conftest import declare_switched_tasks


def test_the_daily_run_repairs(monkeypatch):
    ran, drift = [], ["a use"]
    monkeypatch.setattr(tasks, "reference_use_drift", lambda **asked: ran.append(asked) or drift)

    assert tasks.repair_reference_uses() == 1
    drift.clear()
    assert tasks.repair_reference_uses() is NOTHING_DONE
    assert ran == [{"repair": True}] * 2


def test_it_runs_each_night_and_staff_may_move_it(monkeypatch, settings):
    # Declared anew, as what was declared at startup says nothing of the code as it is now.
    declare_switched_tasks(monkeypatch, settings, oauth_provider_mode="off")

    task = declared_tasks()["repair_reference_uses"]
    assert (task.task, task.crontab, task.staff_may, task.on_restart, str(task.title), str(task.description)) == (
        "repair_reference_uses",
        "30 3 * * *",
        StaffMay.VIEW | StaffMay.PAUSE | StaffMay.RUN_NOW | StaffMay.RESCHEDULE,
        Source.DATABASE,
        "Repair references",
        "Corrects the record of which texts name what, and runs again whatever failed when one did.",
    )
