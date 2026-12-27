"""Every pair of bake answers, and the few bakes CI unit-tests to cover the pairs that change the code.

`uv run python scripts/bake_combinations.py` rewrites docs/bake-combinations.md; tests/test_bake_combinations.py fails
while it, or CI's matrix, is out of date.
"""

import itertools
import json
import sys
from dataclasses import dataclass
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DOC = ROOT / "docs" / "bake-combinations.md"


@dataclass(frozen=True)
class Axis:
    name: str
    values: tuple
    # "code": the answer decides which code is generated. "default": only an env default, which a bake's own tests
    # flip both ways. "services": which services compose runs, covered by test_docker_compose.py's own pairwise.
    shapes: str
    # For "code" answers: the values that generate the same code apart from an env default, collapsed for CI.
    collapse: dict | None = None
    why: str = ""


INCLUDED = "included"
AXES = [
    Axis("include_mobile", (False, True), "code", why="whether apps/mobile exists"),
    Axis(
        "social_login",
        ("on", "off", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED},
        "excluded drops allauth.socialaccount and every provider button",
    ),
    Axis("social_login_only", (False, True), "default", why="SOCIAL_LOGIN__ONLY's default"),
    Axis("account_deletion", ("erase", "anonymize"), "default", why="ACCOUNTS__DELETION's default"),
    Axis(
        "phone",
        ("excluded", "optional", "required"),
        "code",
        why="excluded drops phone numbers; required makes signup ask for one",
    ),
    Axis("phone_enabled", ("on", "off"), "default", why="PHONE__ENABLED's default"),
    Axis("webhooks", ("excluded", "staff", "users"), "code", why="no webhooks, the deployment's, or each person's"),
    Axis("webhooks_enabled", ("on", "off"), "default", why="WEBHOOKS__ENABLED's default"),
    Axis(
        "oauth_provider",
        ("off", "approval", "auto", "excluded"),
        "code",
        {"off": INCLUDED, "approval": INCLUDED, "auto": INCLUDED},
        "excluded drops the OAuth provider app; the others are OAUTH_PROVIDER__MODE's default",
    ),
    Axis(
        "personal_access_tokens",
        ("on", "off", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED},
        "excluded drops apps/tokens",
    ),
    Axis(
        "impersonation",
        ("on", "off", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED},
        "excluded drops apps/impersonation",
    ),
    Axis(
        "invitations",
        ("on", "off", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED},
        "excluded drops apps/invitations and its pages",
    ),
    Axis(
        "billing",
        ("on", "off", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED},
        "excluded drops apps/billing and the mobile membership screen",
    ),
    Axis(
        "name_requirement",
        (
            "username_with_optional_full",
            "full_only",
            "full_and_username",
            "full_with_optional_username",
            "username_only",
        ),
        "default",
        why="ACCOUNTS__NAME_REQUIREMENT's default",
    ),
    Axis(
        "legal_documents",
        ("terms-and-privacy", "terms", "privacy", "none", "excluded"),
        "code",
        {"terms-and-privacy": "some", "terms": "some", "privacy": "some"},
        "none drops the legal library; excluded drops apps/documents; which ones is declarations.py alone",
    ),
    Axis("legal_documents_enabled", ("on", "off"), "default", why="LEGAL_DOCUMENTS__ENABLED's default"),
    Axis(
        "attachments",
        ("on", "off", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED},
        "excluded drops apps/attachments and the rich-text editor; legal documents raise it to what they need",
    ),
    Axis("mfa_required", ("off", "superusers", "staff", "everyone"), "default", why="MFA__REQUIRED's default"),
    Axis("app_session_days", ("90", "30", "365", "0", "site"), "default", why="ACCOUNTS__APP_SESSION_DAYS's default"),
    Axis(
        "profile_photo",
        ("on", "off", "site", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED, "site": INCLUDED},
        "excluded drops the photo, its uploads and the pickers",
    ),
    Axis("delete_inactive_accounts", ("off", "on", "site"), "default", why="ACCOUNTS__INACTIVE__DELETE's default"),
    Axis("minimum_age", ("0", "13", "16", "18", "site"), "default", why="ACCOUNTS__MINIMUM_AGE's default"),
    Axis("store_age_check", ("off", "on", "site"), "default", why="ACCOUNTS__STORE_AGE_CHECK's default"),
    Axis(
        "refuse_temporary_emails",
        ("off", "on", "site"),
        "default",
        why="ACCOUNTS__REFUSE_TEMPORARY_EMAILS's default",
    ),
    Axis(
        "data_export",
        ("on", "off", "site", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED, "site": INCLUDED},
        "excluded drops the data export and its pages",
    ),
    Axis(
        "people_export",
        ("on", "off", "site", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED, "site": INCLUDED},
        "excluded drops the export of people and its page",
    ),
    Axis(
        "offline",
        ("off", "on", "site", "excluded"),
        "code",
        {"on": INCLUDED, "off": INCLUDED, "site": INCLUDED},
        "excluded drops apps/offline and what the database logs for it",
    ),
    Axis("analytics", ("none", "plausible", "umami", "google"), "default", why="ANALYTICS__TOOL's default"),
    Axis("storage", ("garage", "s3", "disk"), "services", why="STORAGE__BACKEND's default and compose's profiles"),
    Axis("cache", ("redis", "database"), "services", why="CACHE__BACKEND's default and compose's profiles"),
    Axis("tls_termination", ("external", "self"), "services", why="whether nginx and certbot terminate TLS"),
]
# Left out of the pairs altogether: they change no code and no default a test reads.
LEFT_OUT = {
    "license": "the LICENSE file's text alone; test_bake_structure.py bakes each one",
    "languages": "free text; the bakes take en, and test_bake_structure.py adds others",
}


def valid(row: dict) -> bool:
    """The answers pre_gen_project.py accepts: providers-only sign-in needs providers."""
    return not (row.get("social_login_only") and row.get("social_login", "on") != "on")


def _possible_pairs() -> set:
    wanted = set()
    for first, second in itertools.combinations(AXES, 2):
        for one, other in itertools.product(first.values, second.values):
            if valid({first.name: one, second.name: other}):
                wanted.add(((first.name, one), (second.name, other)))
    return wanted


def _code_axes() -> list[Axis]:
    return [axis for axis in AXES if axis.shapes == "code"]


def _shape(axis: Axis, value):
    return (axis.collapse or {}).get(value, value)


def _ci_needs(row: dict) -> set:
    """What a unit-tested bake covers: each pair of the code it generates, and each of its answers."""
    code = [axis for axis in _code_axes() if axis.name in row]
    shapes = {
        ((a.name, _shape(a, row[a.name])), (b.name, _shape(b, row[b.name]))) for a, b in itertools.combinations(code, 2)
    }
    return shapes | {(axis.name, row[axis.name]) for axis in AXES if axis.name in row}


def _possible_ci_needs() -> set:
    needs = set()
    for first, second in itertools.combinations(_code_axes(), 2):
        for one, other in itertools.product(first.values, second.values):
            if valid({first.name: one, second.name: other}):
                needs.add(((first.name, _shape(first, one)), (second.name, _shape(second, other))))
    return needs | {(axis.name, value) for axis in AXES for value in axis.values}


def _pairs_met(row: dict) -> set:
    names = [axis.name for axis in AXES if axis.name in row]
    return {((a, row[a]), (b, row[b])) for a, b in itertools.combinations(names, 2)}


def _gain(axis: Axis, value, row: dict, needs: set, pairs: set) -> tuple:
    """What answering `value` adds to `row`: CI's needs first, while any are left, then pairs; the earlier value wins
    a tie."""
    trial = {**row, axis.name: value}
    gained_needs = len((_ci_needs(trial) - _ci_needs(row)) & needs)
    gained_pairs = len((_pairs_met(trial) - _pairs_met(row)) & pairs)
    return (gained_needs, gained_pairs, -axis.values.index(value))


def _seed(need) -> dict:
    """The answers meeting one CI need: a single answer, or a pair of code shapes as the first values with them."""
    if isinstance(need[0], str):
        return {need[0]: need[1]}
    seeded = {}
    for name, shape in need:
        axis = AXES[[each.name for each in AXES].index(name)]
        seeded[name] = next(value for value in axis.values if _shape(axis, value) == shape)
    return seeded


def pairwise() -> tuple[list[dict], int]:
    """
    Rows meeting every valid answer with every other, and how many of the first of them CI bakes. Greedy, axis by
    axis: first toward what CI needs - every pair of code shapes and every answer once - then toward the pairs left.
    Deterministic, so the doc only changes when the answers do.
    """
    pairs = _possible_pairs()
    needs = _possible_ci_needs()
    rows, for_ci = [], 0
    while pairs:
        building_ci = bool(needs)
        # Seeded with a pair still missing, so each row meets at least one; code shapes seed through any value.
        row = dict(min(pairs, key=repr)) if not building_ci else _seed(min(needs, key=repr))
        for axis in AXES:
            if axis.name in row:
                continue
            allowed = [value for value in axis.values if valid({**row, axis.name: value})]
            row[axis.name] = max(allowed, key=lambda value, axis=axis, row=row: _gain(axis, value, row, needs, pairs))
        row = {axis.name: row[axis.name] for axis in AXES}
        needs -= _ci_needs(row)
        pairs -= _pairs_met(row)
        rows.append(row)
        for_ci += building_ci
    return rows, for_ci


def row_id(at: int) -> str:
    return f"pairwise-{at + 1:02d}"


def ci_ids() -> list[str]:
    return [row_id(at) for at in range(pairwise()[1])]


def context(at: int) -> dict:
    """A row as cookiecutter answers, on top of the default context's names."""
    rows, _ = pairwise()
    default = json.loads((ROOT / "tests" / "contexts" / "default.json").read_text())
    return {**default, **rows[at], "project_name": f"Pairwise {at + 1:02d}"}


def _cell(value) -> str:
    return {True: "yes", False: "no"}.get(value, str(value)) if isinstance(value, bool) else str(value)


def render() -> str:
    rows, for_ci = pairwise()
    picked = range(for_ci)
    names = [axis.name for axis in AXES]
    lines = [
        "# Bake combinations",
        "",
        "Generated by `scripts/bake_combinations.py`; `tests/test_bake_combinations.py` fails while this file or",
        "CI's `unit-suites` matrix is out of date. Rewrite it with `uv run python scripts/bake_combinations.py`.",
        "",
        f"Every pair of answers below meets in at least one of these {len(rows)} rows. CI bakes the first {for_ci},",
        "marked, and runs their backend, web and mobile unit suites, each held to 100% coverage. `default` (through",
        "bake-real-ci, with every suite) and `excluded` (unit suites too) run on top.",
        "",
        "## Why these rows, and not the rest",
        "",
        "- An answer marked *code* decides which code is generated. CI covers every pair of them, with the answers",
        "  that only change a default collapsed into one: on, off and approval generate the same code.",
        "- An answer marked *default* sets an env default and nothing else. Each value appears in a CI row, so the",
        "  tests can't lean on one default; pairing them adds nothing, since each bake's tests flip every switch",
        "  both ways at runtime.",
        "- An answer marked *services* picks what compose runs. `test_docker_compose.py` bakes every pair of those,",
        "  config only, and `test_backend.py`'s contexts run the backend against each service.",
        "- A row not marked adds only pairs of defaults, or of a default with code, which the rows above already",
        "  exercise from both sides.",
        "",
        "## The answers",
        "",
        "| Answer | Kind | Values | What it changes |",
        "| --- | --- | --- | --- |",
    ]
    for axis in AXES:
        values = ", ".join(_cell(value) for value in axis.values)
        lines.append(f"| `{axis.name}` | {axis.shapes} | {values} | {axis.why} |")
    for name, why in LEFT_OUT.items():
        lines.append(f"| `{name}` | left out | - | {why} |")
    lines += ["", "## Every row", "", "| Row | CI | " + " | ".join(f"`{name}`" for name in names) + " |"]
    lines.append("| --- | --- | " + " | ".join("---" for _ in names) + " |")
    for at, row in enumerate(rows):
        mark = "yes" if at in picked else ""
        lines.append(f"| {row_id(at)} | {mark} | " + " | ".join(_cell(row[name]) for name in names) + " |")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    DOC.write_text(render())
    sys.stdout.write(f"wrote {DOC.relative_to(ROOT)}; CI bakes {ci_ids()}\n")
