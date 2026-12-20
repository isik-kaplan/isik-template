import re
import struct

import pytest

from hooks._validate import (
    KNOWN_LANGUAGES,
    AnswersInvalid,
    attachments_note,
    parse_requested_languages,
    validate_answers,
    validate_app_id,
    validate_domain,
    validate_free_text,
    validate_icon,
    validate_requested_languages,
    validate_required_fields,
    validate_slugs,
    validate_social_login,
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


@pytest.mark.parametrize("social_login", ["off", "excluded"])
def test_refuses_signing_in_through_providers_alone_without_social_login_on(social_login):
    with pytest.raises(AnswersInvalid) as refused:
        validate_answers(**valid_answers(social_login=social_login, social_login_only=True))
    assert str(refused.value) == (
        f"'social_login_only' needs social login on: with 'social_login' {social_login} nobody could sign in. "
        "Answer social_login_only false, or social_login on."
    )


def test_social_login_is_on_and_not_the_only_way_unless_answered():
    validate_answers(**valid_answers(social_login_only=True))
    validate_answers(**valid_answers(social_login="off"))


@pytest.mark.parametrize(
    ("social_login", "social_login_only"), [("on", True), ("on", False), ("off", False), ("excluded", False)]
)
def test_accepts_every_other_pairing_of_social_login_answers(social_login, social_login_only):
    validate_social_login(social_login, social_login_only)


def test_an_attachments_answer_used_as_given_needs_no_note():
    assert attachments_note("excluded", "excluded", "excluded") is None


def test_a_raised_attachments_answer_says_what_it_became_and_why():
    assert attachments_note("excluded", "on", "terms") == (
        "attachments set to 'on' rather than 'excluded': legal documents (terms) are in this project, and their text "
        "shows uploaded images."
    )


@pytest.mark.parametrize("app_id", ["com.example.app", "app.vendoq.sbs.dendera", "io.x2.y3"])
def test_accepts_an_app_id_both_stores_take(app_id):
    validate_app_id(app_id)


@pytest.mark.parametrize(
    "app_id",
    [
        "app",
        "com.example.",
        ".com.example",
        "com.my-app.mobile",
        "com.my_app.mobile",
        "com.3d.app",
        "Com.Example.App",
        "",
    ],
)
def test_rejects_an_app_id_a_store_would_refuse(app_id):
    message = (
        f"'app_id' ({app_id!r}) must be two or more dot-separated parts of lowercase letters and digits, each "
        "starting with a letter, e.g. com.example.app: the one form both the App Store and Play accept."
    )
    with pytest.raises(AnswersInvalid, match=f"^{re.escape(message)}$"):
        validate_app_id(app_id)


def test_validate_answers_checks_the_app_id_too():
    with pytest.raises(AnswersInvalid, match="'app_id'"):
        validate_answers(**valid_answers(app_id="com.my-app.mobile"))
