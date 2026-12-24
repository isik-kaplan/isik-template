"""What somebody still has to agree to, by the version in force and those before it, and their answer."""

from datetime import timedelta
from uuid import uuid4

import pytest
from django.conf import settings as project
from django.utils import timezone

from apps.common.links import api_path
from apps.documents import declarations
from apps.documents.acceptances import accept_documents_in_force
from apps.documents.models.acceptance import Acceptance
from apps.documents.models.document import Document
from apps.documents.tests.conftest import published, tiptap
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import IMPERSONATOR_SESSION_KEY
{%- endif %}


AGREEMENTS = api_path("documents:document-agreements-list")

pytestmark = pytest.mark.django_db


def _asked(client):
    response = client.get(AGREEMENTS)
    assert response.status_code == 200, response.content
    return response.json()


def _versions(client):
    return [(each["document"], each["label"]) for each in _asked(client)]


def _agree(client, *texts, **kwargs):
    return client.post(AGREEMENTS, {"texts": [str(text) for text in texts]}, content_type="application/json", **kwargs)


def _agreed(user):
    return sorted((a.text.version.document.key, a.text.version.label, a.text.language) for a in user.acceptances.all())


def test_an_account_that_never_agreed_is_asked_with_everything_the_screen_shows(client, signed_in):
    effective_at = timezone.now() - timedelta(days=1)
    version = published(note=" The fees. ", effective_at=effective_at)

    assert _asked(client) == [
        {
            "text": str(version.texts.get().pk),
            "document": "terms-of-service",
            "title": "Terms of Service",
            "label": "1",
            "language": "en",
            "effective_at": effective_at.isoformat().replace("+00:00", "Z"),
            "changes": [{"label": "1", "note": "The fees."}],
            "page": f"{project.FRONTEND_ORIGIN}/docs/legal/terms-of-service/v1",
        }
    ]


def test_nobody_is_asked_about_what_they_agreed_to_at_signup(client, signed_in):
    published()
    accept_documents_in_force(signed_in)

    assert _asked(client) == []


def test_somebody_who_agreed_to_an_earlier_version_is_asked_only_when_the_new_one_requires_it(client, signed_in):
    published()
    accept_documents_in_force(signed_in)

    published(requires_reacceptance=False)
    assert _asked(client) == []

    published()
    assert _versions(client) == [("terms-of-service", "3")]


def test_an_account_that_never_agreed_is_not_asked_when_no_version_required_it(client, signed_in):
    published(requires_reacceptance=False)
    published("privacy-policy")

    assert _versions(client) == [("privacy-policy", "1")]


def test_a_version_that_does_not_ask_leaves_the_one_before_it_owed_and_the_latest_is_agreed_to(client, signed_in):
    published(note="First.")
    accept_documents_in_force(signed_in)
    published(note="Fees.", requires_reacceptance=False)
    published(note="Arbitration.")
    latest = published(note="Spelling.", requires_reacceptance=False)

    (asked,) = _asked(client)
    assert asked["label"] == "4"
    assert asked["effective_at"] is None
    assert asked["changes"] == [
        {"label": "4", "note": "Spelling."},
        {"label": "3", "note": "Arbitration."},
        {"label": "2", "note": "Fees."},
    ]

    response = _agree(client, asked["text"])

    assert (response.status_code, response.json()) == (200, [])
    assert _agreed(signed_in) == [("terms-of-service", "1", "en"), ("terms-of-service", latest.label, "en")]


def test_somebody_who_agreed_to_the_one_that_asked_is_not_asked_about_a_later_one_that_does_not(client, signed_in):
    published()
    published()
    accept_documents_in_force(signed_in)
    published(requires_reacceptance=False)

    assert _asked(client) == []


def test_somebody_who_never_agreed_reads_the_latest_note_alone_and_blank_ones_are_left_out(client, signed_in):
    published(note="First.")
    published(note="Second.")
    assert _asked(client)[0]["changes"] == [{"label": "2", "note": "Second."}]

    published(note="  ")
    assert _asked(client)[0]["changes"] == []


def test_versions_are_compared_as_numbers(client, signed_in):
    published(label="9")
    accept_documents_in_force(signed_in)
    published(label="10")

    assert _versions(client) == [("terms-of-service", "10")]


def test_a_version_dated_ahead_is_asked_about_from_its_day_on(client, signed_in, monkeypatch):
    published()
    accept_documents_in_force(signed_in)
    day = timezone.now() + timedelta(days=3)
    ahead = published(effective_at=day)

    assert _asked(client) == []
    refused = _agree(client, ahead.texts.get().pk)
    assert refused.status_code == 409

    monkeypatch.setattr("apps.documents.models.document.timezone.now", lambda: day)
    assert _versions(client) == [("terms-of-service", "2")]


def test_every_document_is_asked_about_together_in_the_declared_order(client, signed_in):
    published("privacy-policy")
    published("terms-of-service")

    asked = _asked(client)
    assert [each["title"] for each in asked] == ["Terms of Service", "Privacy Policy"]

    assert _agree(client, asked[0]["text"]).json() == [asked[1]]
    assert _agree(client, asked[0]["text"], asked[1]["text"]).json() == []
    # The one agreed to twice is recorded once.
    assert _agreed(signed_in) == [("privacy-policy", "1", "en"), ("terms-of-service", "1", "en")]


def test_the_same_text_twice_in_one_answer_is_one_agreement(client, signed_in):
    text = published().texts.get().pk

    assert _agree(client, text, text).status_code == 200
    assert Acceptance.objects.count() == 1


def test_a_document_changed_meanwhile_is_refused_and_nothing_of_the_answer_is_kept(client, signed_in):
    privacy = published("privacy-policy")
    old = published()
    published()

    response = _agree(client, privacy.texts.get().pk, old.texts.get().pk)

    assert response.status_code == 409
    assert response.json() == {
        "detail": "A document changed meanwhile. Read it again before you agree.",
        "code": "not_in_force",
    }
    assert not Acceptance.objects.exists()


def test_neither_a_draft_nor_a_text_there_is_none_of_can_be_agreed_to(client, signed_in):
    draft = Document.objects.get_or_create(key="terms-of-service")[0].new_draft()
    text = draft.texts.create(language="en", body=tiptap("Not yet."))

    for each in (text.pk, uuid4()):
        response = _agree(client, each)
        assert (response.status_code, response.json()["code"]) == (409, "not_in_force")


@pytest.mark.parametrize("texts", [[], ["not-an-id"], None])
def test_an_answer_naming_no_text_is_refused(client, signed_in, texts):
    published()

    response = client.post(AGREEMENTS, {} if texts is None else {"texts": texts}, content_type="application/json")

    assert response.status_code == 400
    assert not Acceptance.objects.exists()


def test_a_document_no_longer_declared_is_neither_asked_about_nor_agreed_to(client, signed_in, monkeypatch):
    text = published().texts.get().pk
    monkeypatch.setattr(declarations, "LegalDocuments", type("None_", (), {}))

    assert _asked(client) == []
    assert _agree(client, text).status_code == 409


def test_it_is_read_and_agreed_to_in_their_own_language(client, signed_in, a_second_language):
    version = published()
    draft = version.new_draft()
    turkish = draft.texts.create(language="tr", body=tiptap("Kosullar."))
    draft.publish()
    signed_in.language = "tr"
    signed_in.save()

    (asked,) = _asked(client)
    assert (asked["text"], asked["language"]) == (str(turkish.pk), "tr")

    assert _agree(client, asked["text"]).json() == []
    assert _agreed(signed_in) == [("terms-of-service", "2", "tr")]

    # Agreed to in one language, it isn't asked about in another.
    signed_in.language = "en"
    signed_in.save()
    assert _asked(client) == []


def test_a_document_with_nothing_they_could_read_is_not_asked_about(client, signed_in, a_second_language):
    published(language="tr")
    assert _asked(client) == []

    # Nor does it hide the one after it.
    published("privacy-policy")
    assert _versions(client) == [("privacy-policy", "1")]


def test_nobody_signed_out_is_asked_or_answers(client):
    text = published().texts.get().pk

    assert client.get(AGREEMENTS).status_code == 403
    assert _agree(client, text).status_code == 403


def test_no_other_request_is_refused_meanwhile(client, signed_in):
    published()
    assert _asked(client)

    assert client.get("/v0/users/me/").status_code == 200


def test_there_is_nothing_to_ask_while_off(client, signed_in, legal_documents_off):
    text = published().texts.get().pk

    assert client.get(AGREEMENTS).status_code == 404
    assert _agree(client, text).status_code == 404
    assert not Acceptance.objects.exists()
{%- if cookiecutter.impersonation != "excluded" %}


def test_support_signed_in_as_somebody_is_not_asked_and_can_not_agree_for_them(client, signed_in):
    text = published().texts.get().pk
    session = client.session
    session[IMPERSONATOR_SESSION_KEY] = str(uuid4())
    session.save()

    assert _asked(client) == []
    response = _agree(client, text)

    assert response.status_code == 403
    assert response.json() == {
        "detail": "Not while signed in as somebody else for support.",
        "code": "impersonating",
    }
    assert not Acceptance.objects.exists()
{%- endif %}
