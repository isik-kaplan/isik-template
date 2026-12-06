from datetime import timedelta

from apps.documents import tasks


def test_the_sweep_deletes_what_no_document_has_shown_for_a_day(monkeypatch):
    swept = []
    monkeypatch.setattr(tasks, "sweep_unused_attachments", swept.append)

    tasks.sweep_attachments()

    assert swept == [timedelta(days=1)]
