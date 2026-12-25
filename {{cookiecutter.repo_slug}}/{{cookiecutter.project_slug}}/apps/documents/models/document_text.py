from django.conf import settings
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from isik.common.utils.functional import returns
from isik.django.apps.common.db import redeclare
from isik.django.apps.common.db.richtext.variables import Variable
from isik.django.apps.documents import bases
from isik.django.apps.documents.choices import Status

from apps.attachments.libraries import {% if cookiecutter.legal_documents != "none" %}LEGAL, {% endif %}SHARED


class DocumentText(bases.AbstractDocumentText):
    # Its images come from {% if cookiecutter.legal_documents != "none" %}the legal library or {% endif %}the shared one, nowhere else. What it names freezes as it is
    # published, so the text somebody agreed to never changes under them.
    body = redeclare(
        bases.AbstractDocumentText.body,
        attachment_libraries=[{% if cookiecutter.legal_documents != "none" %}LEGAL, {% endif %}SHARED],
        variables=[
            Variable("company", label=_("Company name"), value=returns(settings.PROJECT_NAME), snapshot=True),
            Variable(
                "contact_email", label=_("Contact email"), value=returns(settings.DEFAULT_FROM_EMAIL), snapshot=True
            ),
            Variable(
                "version",
                label=_("Version"),
                value=lambda text: text.version.label,
                source="version.label",
                snapshot=True,
            ),
            Variable(
                "in_force_from",
                label=_("In force from"),
                # Its own date, else the day it is published.
                value=lambda text: (text.version.effective_at or timezone.now()).date().isoformat(),
                source="version.effective_at",
                snapshot=True,
            ),
            Variable(
                "document_link",
                label=_("Document link"),
                # Where anybody reads it on the website, whichever version is in force.
                value=lambda text: text.version.document.page,
                source="version.document.key",
                snapshot=True,
            ),
        ],
        references=["document"],
        # A title it names is written in the text's own language, whoever saves it.
        language=lambda text: text.language,
        snapshot_when=lambda text: text.version.status == Status.PUBLISHED,
    )

    class Meta(bases.AbstractDocumentText.Meta):
        db_table = "legal_document_text"
        verbose_name = _("document text")
        verbose_name_plural = _("document texts")
