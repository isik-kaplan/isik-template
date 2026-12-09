from apps.attachments import tasks


def test_the_sweep_hands_isik_the_work_and_the_libraries_say_how_soon(monkeypatch):
    swept = []
    monkeypatch.setattr(tasks, "sweep_unused_attachments", lambda: swept.append(True))

    tasks.sweep_attachments()

    assert swept == [True]
