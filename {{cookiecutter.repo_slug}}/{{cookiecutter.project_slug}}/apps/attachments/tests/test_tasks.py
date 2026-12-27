from isik.django.apps.tasks.declarations import NOTHING_DONE

from apps.attachments import tasks


def test_the_sweep_hands_isik_the_work_and_the_libraries_say_how_soon(monkeypatch):
    left = [0, 2]
    monkeypatch.setattr(tasks, "sweep_unused_attachments", left.pop)

    assert tasks.sweep_attachments() == 2
    assert tasks.sweep_attachments() is NOTHING_DONE
