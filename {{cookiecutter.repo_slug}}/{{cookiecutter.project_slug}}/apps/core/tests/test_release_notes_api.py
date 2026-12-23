"""Anybody can read What's new: each release's notes, newest first, in their language where translated."""

import pytest

from apps.common.links import api_path
from apps.core.api.viewsets.release_notes import ReleaseNotesViewSet


NOTES = api_path("core:release-notes-list")
ENGLISH = "## [Unreleased]\n- Soon.\n\n## [0.2.0] - 2026-12-21\n- A `faster` start.\n"
GERMAN = "## [Unreleased]\n\n## [0.2.0] - 2026-12-21\n- Ein schnellerer Start.\n"


@pytest.fixture(autouse=True)
def files(settings, tmp_path):
    settings.BASE_DIR = tmp_path
    settings.LANGUAGES = [("en", "English"), ("de", "German"), ("fr", "French")]
    settings.OFFERED_LANGUAGES = ["en", "de", "fr"]
    (tmp_path / "RELEASE_NOTES").mkdir()
    (tmp_path / "RELEASE_NOTES" / "en.md").write_text(ENGLISH)
    (tmp_path / "RELEASE_NOTES" / "de.md").write_text(GERMAN)
    ReleaseNotesViewSet.releases.cache_clear()
    yield tmp_path
    ReleaseNotesViewSet.releases.cache_clear()


@pytest.mark.django_db
def test_anybody_reads_the_releases_without_unreleased_as_plain_text_cacheable(client):
    response = client.get(NOTES)

    assert response.status_code == 200
    assert response.json() == [{"version": "0.2.0", "date": "2026-12-21", "notes": ["A faster start."]}]
    assert response["Cache-Control"] == "public, max-age=300"
    assert "Accept-Language" in [name.strip() for name in response["Vary"].split(",")]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("asked", "header", "note"),
    [
        ("de", "", "Ein schnellerer Start."),
        ("", "de", "Ein schnellerer Start."),
        ("fr", "", "A faster start."),
        ("../secrets", "", "A faster start."),
    ],
    ids=["asked", "by the request", "untranslated", "not a language"],
)
def test_the_notes_come_in_the_language_asked_or_english(client, asked, header, note):
    response = client.get(NOTES, {"language": asked} if asked else {}, HTTP_ACCEPT_LANGUAGE=header)

    assert response.json()[0]["notes"] == [note]


@pytest.mark.django_db
def test_reads_each_file_once_per_process(client, files):
    client.get(NOTES)
    (files / "RELEASE_NOTES" / "en.md").write_text("## [Unreleased]\n\n## [9.0.0] - 2027-01-01\n- Later.\n")

    assert client.get(NOTES).json()[0]["version"] == "0.2.0"


@pytest.mark.django_db
def test_a_bad_token_does_not_stop_anybody_reading_them(client):
    assert client.get(NOTES, HTTP_AUTHORIZATION="Bearer nonsense").status_code == 200
