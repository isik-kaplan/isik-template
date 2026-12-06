import re
import struct
from pathlib import Path

import pytest

from hooks._validate import (
    KNOWN_LANGUAGES,
    RESERVED_PATH_SEGMENTS,
    AnswersInvalid,
    legal_document_paths,
    parse_requested_languages,
    validate_answers,
    validate_domain,
    validate_free_text,
    validate_icon,
    validate_requested_languages,
    validate_required_fields,
    validate_slugs,
)


def valid_answers(**overrides: str) -> dict:
    return {
        "project_name": "Test Project",
        "project_slug": "test_project",
        "repo_slug": "test-project",
        "description": "A test project.",
        "author_name": "Jane Doe",
        "author_email": "jane@example.test",
        "domain": "example.test",
        "languages": "en",
        **overrides,
    }


def test_accepts_a_fully_valid_set_of_answers():
    validate_answers(**valid_answers())


@pytest.mark.parametrize("field_name", ["project_name", "description", "author_name", "author_email", "domain"])
def test_rejects_a_blank_required_field(field_name):
    with pytest.raises(AnswersInvalid, match=field_name):
        validate_answers(**valid_answers(**{field_name: ""}))


@pytest.mark.parametrize("field_name", ["project_name", "description", "author_name", "author_email"])
def test_rejects_a_whitespace_only_required_field(field_name):
    with pytest.raises(AnswersInvalid, match=field_name):
        validate_required_fields(**{field_name: "   "})


def test_required_fields_accepts_non_blank_values():
    validate_required_fields(project_name="x", description="y")


@pytest.mark.parametrize("domain", ["localhost", "127.0.0.1", "0.0.0.0", "admin.localhost", "LOCALHOST"])
def test_rejects_localhost_style_domains(domain):
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_domain(domain)
    assert str(excinfo.value) == (
        f"'domain' ({domain!r}) can't be localhost or *.localhost - cross-subdomain session/CSRF "
        "cookies need a real registrable domain (Domain=.<domain>). Use a .test domain for local "
        "dev (e.g. myproject.test) and add it to /etc/hosts, or use your real deployment domain."
    )


def test_rejects_a_domain_with_no_dot():
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_domain("no-dot-domain")
    assert str(excinfo.value) == (
        "'domain' ('no-dot-domain') needs at least one dot, e.g. myproject.test or myproject.com."
    )


def test_accepts_a_real_domain():
    validate_domain("my-app2.example.test")


@pytest.mark.parametrize("domain", ['ex"ample.test', "example.test/path", "exa mple.test", "example_x.test"])
def test_rejects_a_domain_with_characters_a_hostname_cannot_have(domain):
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_domain(domain)
    assert str(excinfo.value) == f"'domain' ({domain!r}) can only contain letters, digits, '.' and '-'."


def test_accepts_an_uppercase_domain_as_its_lowercase_form():
    validate_domain("Example.TEST")


@pytest.mark.parametrize(
    ("slug_name", "value"),
    [("project_slug", "a"), ("project_slug", "my_app_2"), ("repo_slug", "a"), ("repo_slug", "my-app-2")],
)
def test_accepts_valid_slugs(slug_name, value):
    validate_slugs(**{slug_name: value})


@pytest.mark.parametrize(
    ("slug_name", "value", "pattern"),
    [
        ("project_slug", "my_app_(v2)", "[a-z][a-z0-9_]*"),
        ("project_slug", "my-app", "[a-z][a-z0-9_]*"),
        ("project_slug", "2app", "[a-z][a-z0-9_]*"),
        ("project_slug", "My_app", "[a-z][a-z0-9_]*"),
        ("project_slug", "", "[a-z][a-z0-9_]*"),
        ("project_slug", "app\n", "[a-z][a-z0-9_]*"),
        ("repo_slug", "my-app-(v2)", "[a-z][a-z0-9-]*"),
        ("repo_slug", "my_app", "[a-z][a-z0-9-]*"),
        ("repo_slug", "-app", "[a-z][a-z0-9-]*"),
        ("repo_slug", "app\n", "[a-z][a-z0-9-]*"),
    ],
)
def test_rejects_invalid_slugs(slug_name, value, pattern):
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_slugs(**{slug_name: value})
    assert str(excinfo.value) == (
        f"'{slug_name}' ({value!r}) must match {pattern} - pick a project_name made of letters, digits, "
        f"spaces, '-' and '_', or answer '{slug_name}' directly."
    )


@pytest.mark.parametrize(
    ("field_name", "value"),
    [("project_name", "My App-2_x"), ("description", "A team's $5 app"), ("author_email", "o'brien@example.test")],
)
def test_accepts_free_text_without_forbidden_characters(field_name, value):
    validate_free_text(**{field_name: value})


@pytest.mark.parametrize(
    ("field_name", "value", "listed"),
    [
        ("project_name", 'A "quoted" app', '"'),
        ("project_name", "back\\slash", "\\"),
        ("project_name", "Bob's app", "'"),
        ("project_name", "run `this`", "`"),
        ("project_name", "cash $app", "$"),
        ("project_name", "all \" \\ ' ` $", "\" $ ' \\ `"),
        ("description", 'A "simple" app', '"'),
        ("description", "back\\slash", "\\"),
        ("author_email", 'a"b@example.test', '"'),
        ("author_email", "a\\b@example.test", "\\"),
    ],
)
def test_rejects_free_text_with_forbidden_characters(field_name, value, listed):
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_free_text(**{field_name: value})
    assert str(excinfo.value) == f"'{field_name}' ({value!r}) can't contain {listed}."


@pytest.mark.parametrize(
    ("override", "match"),
    [
        ({"project_slug": "my_app_(v2)"}, "'project_slug'"),
        ({"repo_slug": "my-app-(v2)"}, "'repo_slug'"),
        ({"project_name": 'A "quoted" app'}, "'project_name'"),
        ({"description": 'A "simple" app'}, "'description'"),
        ({"author_email": 'a"b@example.test'}, "'author_email'"),
    ],
)
def test_validate_answers_checks_slugs_and_free_text_too(override, match):
    with pytest.raises(AnswersInvalid, match=match):
        validate_answers(**valid_answers(**override))


def test_author_name_may_carry_any_character():
    # It only lands in tojson-escaped hook literals, the LICENSE and .po comments.
    validate_answers(**valid_answers(author_name='O\'Brien "Q" \\ `x` $y'))


def test_validate_answers_rejects_an_unknown_language_too():
    # Proves the raw string is parsed and forwarded.
    with pytest.raises(AnswersInvalid, match="Unknown languages"):
        validate_answers(**valid_answers(languages="en,not-a-real-language"))


def test_validate_answers_accepts_the_default_english_only_languages():
    # Left out, so the parameter's own default is what's accepted.
    answers = valid_answers()
    del answers["languages"]
    validate_answers(**answers)


def test_parses_requested_languages_from_a_comma_separated_string():
    assert parse_requested_languages("en, tr ,,fr") == ["en", "tr", "fr"]


def test_rejects_an_empty_language_list():
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_requested_languages(parse_requested_languages(""))
    assert str(excinfo.value) == "'languages' must list at least one language code, e.g. 'en' or 'en,tr'."


def test_accepts_english_only():
    validate_requested_languages(["en"])


def test_accepts_english_plus_other_known_languages():
    validate_requested_languages(["en", "tr", "fr"])


def test_rejects_languages_not_starting_with_english():
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_requested_languages(["tr", "en"])
    assert str(excinfo.value) == (
        "'languages' (tr, en) must start with 'en' - every string in this template is authored in "
        "English first; other languages are translated from it, never instead of it."
    )


def test_rejects_a_language_list_missing_english_entirely():
    with pytest.raises(AnswersInvalid, match="must start with 'en'"):
        validate_requested_languages(["tr"])


def test_rejects_an_unknown_language():
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_requested_languages(["en", "not-a-real-language"])
    assert str(excinfo.value) == (
        f"Unknown languages: not-a-real-language. Valid values: {', '.join(sorted(KNOWN_LANGUAGES))}."
    )


def test_rejects_multiple_unknown_languages_joined_with_a_real_separator():
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_requested_languages(["en", "not-real", "also-not-real"])
    message = str(excinfo.value)
    assert message.startswith("Unknown languages: also-not-real, not-real. Valid values:")


def test_rejects_a_duplicated_language():
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_requested_languages(["en", "tr", "tr"])
    assert str(excinfo.value) == "'languages' lists the same language more than once: tr."


def test_rejects_multiple_duplicated_languages_joined_with_a_real_separator():
    with pytest.raises(AnswersInvalid) as excinfo:
        validate_requested_languages(["en", "tr", "tr", "fr", "fr"])
    assert str(excinfo.value) == "'languages' lists the same language more than once: fr, tr."


def _png(tmp_path, width, height, name="icon.png"):
    """The signature and IHDR's length, type, width and height, then the rest of the file."""
    path = tmp_path / name
    header = b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", width, height)
    path.write_bytes(header + bytes(range(256)))
    return path


def test_an_empty_icon_keeps_the_placeholder():
    validate_icon("")


# 2**31 reads as negative if the size were taken as signed.
@pytest.mark.parametrize("size", [512, 1024, 2**31])
def test_accepts_a_square_png_of_at_least_512(tmp_path, size):
    validate_icon(str(_png(tmp_path, size, size)))


def test_accepts_an_icon_under_the_home_directory(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path))
    _png(tmp_path, 512, 512)

    validate_icon("~/icon.png")


def test_rejects_a_relative_icon_path(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    _png(tmp_path, 512, 512)

    with pytest.raises(
        AnswersInvalid, match=r"^'icon' \('icon.png'\) must be an absolute path - the hook doesn't run where you do\.$"
    ):
        validate_icon("icon.png")


def test_rejects_an_icon_that_is_not_a_file(tmp_path):
    with pytest.raises(AnswersInvalid, match=r"^'icon' \(.*\) is not a file\.$"):
        validate_icon(str(tmp_path))


def test_rejects_an_icon_that_is_not_a_png(tmp_path):
    path = tmp_path / "icon.jpg"
    path.write_bytes(b"\xff\xd8\xff\xe0" + bytes(20))

    with pytest.raises(AnswersInvalid, match=r"^'icon' \(.*\) must be a PNG\.$"):
        validate_icon(str(path))


@pytest.mark.parametrize(("width", "height"), [(1024, 512), (512, 1024)])
def test_rejects_an_icon_that_is_not_square(tmp_path, width, height):
    with pytest.raises(AnswersInvalid, match=rf"^'icon' \(.*\) is {width}x{height}; it must be square\.$"):
        validate_icon(str(_png(tmp_path, width, height)))


def test_rejects_an_icon_smaller_than_512(tmp_path):
    with pytest.raises(AnswersInvalid, match=r"^'icon' \(.*\) is 511px; it must be at least 512px\.$"):
        validate_icon(str(_png(tmp_path, 511, 511)))


def test_validate_answers_checks_the_icon_too(tmp_path):
    with pytest.raises(AnswersInvalid, match="must be square"):
        validate_answers(**valid_answers(icon=str(_png(tmp_path, 1024, 512))))


TERMS = "terms_of_service_url"
PRIVACY = "privacy_policy_url"


def _paths(legal_documents=True, domain="example.test", **urls):
    return legal_document_paths(domain, legal_documents, {TERMS: "", PRIVACY: "", **urls})


def test_legal_documents_default_to_their_pages_under_legal():
    terms, privacy = "https://example.test/legal/terms-of-service", "https://example.test/legal/privacy-policy"

    assert _paths(**{TERMS: terms, PRIVACY: privacy}) == {
        "terms-of-service": "/legal/terms-of-service",
        "privacy-policy": "/legal/privacy-policy",
    }


def test_a_legal_document_may_live_anywhere_on_the_domain_the_app_leaves_free():
    assert _paths(**{TERMS: " https://Example.test/terms/current "}) == {"terms-of-service": "/terms/current"}


def test_no_legal_documents_means_none_at_all():
    assert _paths(legal_documents=False) == {}


def test_an_empty_url_leaves_that_document_out():
    assert _paths(**{PRIVACY: "https://example.test/privacy"}) == {"privacy-policy": "/privacy"}


def test_rejects_a_url_given_when_there_are_to_be_no_legal_documents():
    with pytest.raises(AnswersInvalid, match="'privacy_policy_url' is set, but 'legal_documents' is no"):
        _paths(legal_documents=False, **{PRIVACY: "https://example.test/privacy"})


def test_rejects_legal_documents_with_no_url_for_any():
    with pytest.raises(AnswersInvalid, match=r"^'legal_documents' is yes, so give at least one document's URL\.$"):
        _paths(**{TERMS: "  "})


@pytest.mark.parametrize("value", ["yes", 1, None])
def test_rejects_a_legal_documents_answer_that_is_not_a_boolean(value):
    with pytest.raises(AnswersInvalid, match="must be true or false"):
        _paths(legal_documents=value, **{TERMS: "https://example.test/terms"})


@pytest.mark.parametrize(
    "url",
    [
        "http://example.test/terms",
        "https://example-test/terms",
        "https://other.test/terms",
        "https://example.test.evil.test/terms",
        "https://admin.example.test/terms",
        "https://example.test",
        "https://example.test/",
        "https://example.test/terms/",
        "https://example.test/Terms",
        "https://example.test/terms?v=1",
        "https://example.test/terms#top",
        "https://example.test//terms",
        "https://example.test/-terms",
        "https://example.test/terms-",
        "https://example.test/terms--of",
        "https://example.test/terms_of",
    ],
)
def test_rejects_a_url_that_is_not_a_plain_page_on_the_domain(url):
    with pytest.raises(
        AnswersInvalid,
        match=r"must be a page on https://example\.test, .* e\.g\. https://example\.test/legal/terms-of-service\.",
    ):
        _paths(**{TERMS: url})


@pytest.mark.parametrize("segment", sorted(RESERVED_PATH_SEGMENTS))
def test_rejects_a_url_under_a_path_the_app_serves(segment):
    with pytest.raises(AnswersInvalid, match="is a path the app already serves"):
        _paths(**{TERMS: f"https://example.test/{segment}/terms"})


def test_rejects_a_url_under_legal_that_is_another_documents_page():
    with pytest.raises(AnswersInvalid, match="is a path the app already serves"):
        _paths(**{TERMS: "https://example.test/legal/privacy-policy"})


def test_rejects_two_documents_at_one_url():
    with pytest.raises(AnswersInvalid, match="'privacy_policy_url' .* is another document's URL too"):
        _paths(**{TERMS: "https://example.test/legal-texts", PRIVACY: "https://example.test/legal-texts"})


def test_validate_answers_checks_the_legal_documents_too():
    with pytest.raises(AnswersInvalid, match="give at least one document's URL"):
        validate_answers(**valid_answers(), legal_documents=True)

    validate_answers(**valid_answers(), legal_documents=True, privacy_policy_url="https://example.test/privacy")
    validate_answers(**valid_answers(), legal_documents=True, terms_of_service_url="https://example.test/terms")


def test_reserved_paths_name_every_page_of_the_web_app_but_its_legal_ones():
    relative = "{{cookiecutter.repo_slug}}/{{cookiecutter.project_slug}}-frontend/apps/web/src/app"
    # Up from here, since mutmut runs these from a copy under mutants/ that holds no template.
    app = next(parent / relative for parent in Path(__file__).resolve().parents if (parent / relative).is_dir())
    pages = {path.name for path in app.iterdir() if path.is_dir()} - {"legal"}

    assert pages <= RESERVED_PATH_SEGMENTS


def test_reserved_paths_name_every_page_the_admin_host_serves_at_its_root():
    relative = "{{cookiecutter.repo_slug}}/{{cookiecutter.project_slug}}-frontend/apps/web/src/proxy.ts"
    proxy = next(parent / relative for parent in Path(__file__).resolve().parents if (parent / relative).is_file())
    pages = re.search(r"const ADMIN_PAGES = /\^\\/\(([a-z|-]+)\)", proxy.read_text()).group(1).split("|")

    assert set(pages) <= RESERVED_PATH_SEGMENTS
