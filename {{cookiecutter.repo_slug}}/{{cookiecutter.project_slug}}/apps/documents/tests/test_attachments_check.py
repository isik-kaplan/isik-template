from django.apps import apps
from django.core.checks import run_checks

from apps.documents.attachments_check import legal_documents_have_their_images


def test_legal_documents_on_refuse_to_start_with_attachments_off(settings):
    settings.LEGAL_DOCUMENTS_ENABLED, settings.ATTACHMENTS_ENABLED = True, False

    (error,) = legal_documents_have_their_images(None)

    assert (error.id, error.msg, error.hint) == (
        "documents.E001",
        "LEGAL_DOCUMENTS__ENABLED is on and ATTACHMENTS__ENABLED is off, so the documents' images would not be served.",
        "Turn ATTACHMENTS__ENABLED on, or LEGAL_DOCUMENTS__ENABLED off.",
    )
    assert "documents.E001" in {message.id for message in run_checks()}


def test_either_switch_on_its_own_is_fine(settings):
    for legal, attachments in ((True, True), (False, False), (False, True)):
        settings.LEGAL_DOCUMENTS_ENABLED, settings.ATTACHMENTS_ENABLED = legal, attachments

        assert legal_documents_have_their_images(None) == []


def test_ready_registers_the_check_and_the_rows_written_after_migrating(monkeypatch):
    """Run again here: the run at startup happened before any test could change what it does."""
    imported = []
    monkeypatch.setattr("apps.documents.apps.import_module", imported.append)

    apps.get_app_config("documents").ready()

    assert imported == ["apps.documents.attachments_check", "apps.documents.receivers"]
