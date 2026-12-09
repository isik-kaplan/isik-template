"""How far each language's backend catalog is translated, and the check that warns when it is not all the way."""

import pytest
from django.test import override_settings

from apps.common.checks import every_language_is_translated
from apps.common.translations import catalog_coverage


HEADER = 'msgid ""\nmsgstr ""\n"Language: tr\\n"\n'


def po(tmp_path, *entries, language="tr"):
    path = tmp_path / language / "LC_MESSAGES" / "django.po"
    path.parent.mkdir(parents=True)
    path.write_text("\n\n".join([HEADER, *entries]) + "\n", encoding="utf-8")
    return path


@pytest.mark.parametrize(
    ("entries", "expected"),
    [
        ([], (0, 0)),
        (['msgid "Staff"\nmsgstr "Personel"'], (1, 1)),
        (['msgid "Staff"\nmsgstr ""'], (0, 1)),
        # Waiting for somebody to confirm it: shown in English until then.
        (['#, fuzzy\nmsgid "Staff"\nmsgstr "Personel"'], (0, 1)),
        # Strings broken over lines, as gettext wraps long ones.
        (['msgid ""\n"Long "\n"one"\nmsgstr ""\n"Uzun "\n"bir"'], (1, 1)),
        (['msgid ""\n"Long "\n"one"\nmsgstr ""'], (0, 1)),
        # Every plural form, or it is not done.
        (['msgid "a day"\nmsgid_plural "days"\nmsgstr[0] "gün"\nmsgstr[1] "gün"'], (1, 1)),
        (['msgid "a day"\nmsgid_plural "days"\nmsgstr[0] "gün"\nmsgstr[1] ""'], (0, 1)),
        # An escaped quote is part of the string, not its end.
        (['msgid "Say \\"hi\\""\nmsgstr "\\"Selam\\" de"'], (1, 1)),
        # One character is a translation too.
        (['msgid "A"\nmsgstr "B"'], (1, 1)),
        # "fuzzy" in the text is no fuzzy flag, and a flag without it is no fuzzy one.
        (['msgid "fuzzy logic"\nmsgstr "bulanık mantık"'], (1, 1)),
        (['#, python-format\nmsgid "%s"\nmsgstr "%s"'], (1, 1)),
        # A wrapped msgid whose last line is blank still has text, and so does a msgstr ending in one.
        (['msgid ""\n"Long"\n""\nmsgstr ""\n"Uzun"\n""'], (1, 1)),
        (['msgid "Staff"\nmsgstr "Personel"', 'msgid "Groups"\nmsgstr ""', '#~ msgid "Gone"'], (1, 2)),
    ],
)
def test_a_catalog_counts_what_is_translated_of_its_messages(tmp_path, entries, expected):
    assert catalog_coverage(po(tmp_path, *entries)) == expected


def check(tmp_path, languages=(("en", "English"), ("tr", "Turkish")), debug=True):
    with override_settings(LANGUAGES=list(languages), LANGUAGE_CODE="en", LOCALE_PATHS=[tmp_path], DEBUG=debug):
        return every_language_is_translated(None)


def test_a_production_check_says_nothing_of_translations(tmp_path):
    """It fails a deploy on any warning; an unfinished language is for development to see."""
    assert check(tmp_path, debug=False) == []


def test_english_alone_needs_no_catalog(tmp_path):
    assert check(tmp_path, languages=[("en", "English")]) == []


@pytest.mark.parametrize("with_file", [False, True])
def test_a_language_with_no_messages_yet_is_told_to_make_them(tmp_path, with_file):
    if with_file:
        po(tmp_path)

    [warning] = check(tmp_path)

    assert warning.id == "common.W001"
    assert warning.msg == "The tr catalog has no messages yet, so every backend string shows in English."
    assert warning.hint == (
        f"Run `python manage.py makemessages -l tr`, then translate {tmp_path}/tr/LC_MESSAGES/django.po."
    )


def test_a_partly_translated_language_says_how_far_it_has_got(tmp_path):
    po(tmp_path, 'msgid "Staff"\nmsgstr "Personel"', 'msgid "Groups"\nmsgstr "Gruplar"', 'msgid "People"\nmsgstr ""')

    [warning] = check(tmp_path)

    assert warning.id == "common.W002"
    assert warning.msg == "The tr catalog is 66% translated (2 of 3); the rest shows in English."
    assert warning.hint == (
        f"Translate what is left in {tmp_path}/tr/LC_MESSAGES/django.po, then `python manage.py compilemessages`."
    )


def test_a_fully_translated_language_says_nothing(tmp_path):
    po(tmp_path, 'msgid "Staff"\nmsgstr "Personel"')

    assert check(tmp_path) == []
