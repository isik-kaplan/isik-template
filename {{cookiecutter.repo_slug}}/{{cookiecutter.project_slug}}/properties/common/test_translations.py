"""However a catalog is written, what it counts as translated is what shows in that language, and the check says
how far each language has got."""

import tempfile
from pathlib import Path

from django.test import override_settings
from hypothesis import example, given
from hypothesis import strategies as st

from apps.common.checks import every_language_is_translated
from apps.common.translations import catalog_coverage


# Each way gettext writes an entry, and whether that one counts as translated.
ENTRIES = {
    "translated": ('msgid "Staff"\nmsgstr "Personel"', True),
    "empty": ('msgid "Staff"\nmsgstr ""', False),
    "fuzzy": ('#, fuzzy\nmsgid "Staff"\nmsgstr "Personel"', False),
    "plural": ('msgid "a day"\nmsgid_plural "days"\nmsgstr[0] "gün"\nmsgstr[1] "gün"', True),
    "plural half": ('msgid "a day"\nmsgid_plural "days"\nmsgstr[0] "gün"\nmsgstr[1] ""', False),
    "wrapped": ('msgid ""\n"Long "\n"one"\nmsgstr ""\n"Uzun "\n"bir"', True),
    "wrapped empty": ('msgid ""\n"Long "\n"one"\nmsgstr ""', False),
    "obsolete": ('#~ msgid "Gone"\n#~ msgstr "Gitti"', None),
}
HEADER = 'msgid ""\nmsgstr ""\n"Language: tr\\n"'
kinds = st.lists(st.sampled_from(sorted(ENTRIES)), max_size=8)


def written(root, kinds):
    po = Path(root) / "tr" / "LC_MESSAGES" / "django.po"
    po.parent.mkdir(parents=True)
    po.write_text("\n\n".join([HEADER, *(ENTRIES[kind][0] for kind in kinds)]) + "\n", encoding="utf-8")
    return po


@given(kinds)
def test_a_catalog_counts_each_message_once_and_the_translated_ones_as_translated(kinds):
    counted = [ENTRIES[kind][1] for kind in kinds if ENTRIES[kind][1] is not None]
    with tempfile.TemporaryDirectory() as root:
        assert catalog_coverage(written(root, kinds)) == (sum(counted), len(counted))


@given(kinds, st.booleans(), st.booleans())
# Every answer, pinned: no catalog, none translated, some, all, and a production check saying nothing.
@example([], False, True)
@example(["empty"], True, True)
@example(["translated", "empty", "fuzzy"], True, True)
@example(["translated", "plural"], True, True)
@example(["empty"], True, False)
def test_the_check_says_how_far_a_language_has_got_in_development_only(kinds, exists, debug):
    counted = [ENTRIES[kind][1] for kind in kinds if ENTRIES[kind][1] is not None]
    translated, total = (sum(counted), len(counted)) if exists else (0, 0)
    with tempfile.TemporaryDirectory() as root:
        if exists:
            written(root, kinds)
        with override_settings(
            LANGUAGES=[("en", "English"), ("tr", "Turkish")], LANGUAGE_CODE="en", LOCALE_PATHS=[root], DEBUG=debug
        ):
            said = [warning.id for warning in every_language_is_translated(None)]

    if not debug or (total and translated == total):
        assert said == []
    else:
        assert said == ["common.W001" if total == 0 else "common.W002"]
