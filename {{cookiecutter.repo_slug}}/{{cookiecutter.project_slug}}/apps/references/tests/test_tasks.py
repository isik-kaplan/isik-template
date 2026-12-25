from isik.django.scheduling import declared_tasks

from apps.references import tasks


def test_the_daily_run_repairs(monkeypatch):
    ran = []
    monkeypatch.setattr(tasks, "reference_use_drift", lambda **asked: ran.append(asked))

    tasks.repair_reference_uses()

    assert ran == [{"repair": True}]


def test_it_is_scheduled():
    task = declared_tasks()["repair_reference_uses"]

    assert (task.task, task.crontab) == ("repair_reference_uses", "30 3 * * *")
