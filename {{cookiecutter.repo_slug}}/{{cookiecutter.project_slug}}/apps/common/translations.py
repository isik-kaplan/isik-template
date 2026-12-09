"""How much of each language's backend catalog is translated, for the system check that says so."""

from pathlib import Path


def _has_text(line: str) -> bool:
    """Whether a line's quoted string is not empty: `msgstr ""` is, `"Uzun "` is not."""
    return line.index('"') + 1 < line.rindex('"')


def catalog_coverage(po: Path) -> tuple[int, int]:
    """(translated, total) messages in a .po file. The header is no message; a fuzzy one is not yet translated."""
    translated = total = 0
    for entry in po.read_bytes().decode().split("\n\n"):
        fuzzy, msgid, msgstrs, field = False, False, [], None
        for line in entry.splitlines():
            if line.startswith("#,"):
                fuzzy = fuzzy or "fuzzy" in line
            elif line.startswith('"') and field == "msgid":
                msgid = msgid or _has_text(line)
            elif line.startswith('"') and field == "msgstr":
                msgstrs[-1] = msgstrs[-1] or _has_text(line)
            elif line.startswith("msgid "):
                field, msgid = "msgid", _has_text(line)
            elif line.startswith("msgstr"):
                field = "msgstr"
                msgstrs.append(_has_text(line))
        if msgid:
            total += 1
            translated += not fuzzy and all(msgstrs)
    return translated, total
