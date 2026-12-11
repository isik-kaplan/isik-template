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
