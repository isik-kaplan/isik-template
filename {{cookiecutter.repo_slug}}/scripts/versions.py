"""One version for the whole project: the backend's __version__, which every package.json carries too, and
CHANGELOG.md says what is in it.

    python scripts/versions.py check       fails, naming each file, while one differs or the changelog is off
    python scripts/versions.py set 1.2.0   writes it everywhere, the lock files' own entries included, and makes the
                                           changelog's Unreleased changes that release

The mobile app reads its package.json's, so a store build shows it too. Stores' build numbers (ios.buildNumber,
android.versionCode in app.config.ts) are raised per upload instead, and stay out of this.
"""

import json
import re
import sys
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "{{ cookiecutter.project_slug }}" / "{{ cookiecutter.project_slug }}" / "__init__.py"
FRONTEND = ROOT / "{{ cookiecutter.project_slug }}-frontend"
DECLARED = re.compile(r'^__version__ = "([^"]*)"$', re.MULTILINE)
CARRIED = re.compile(r'^(  "version": )"[^"]*"', re.MULTILINE)
# Only release numbers: what npm accepts as a version, and what a store shows.
RELEASE = re.compile(r"^\d+\.\d+\.\d+$")
CHANGELOG = ROOT / "CHANGELOG.md"
UNRELEASED = "## [Unreleased]"
RELEASED = re.compile(r"^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})$")
# Keep a Changelog's kinds of change, in the order a release lists them.
KINDS = ["Added", "Changed", "Deprecated", "Removed", "Fixed", "Security"]
LINK = re.compile(r"^\[[^\]]+\]: \S+$")


def releases(text):
    """The changelog as [version, {kind: [entries]}] pairs, Unreleased first as None; ValueError names what is off."""
    found = []
    kind = None
    for number, line in enumerate(text.splitlines(), 1):
        where = f"line {number}"
        if line == UNRELEASED:
            if found:
                raise ValueError(
                    f"{where}: [Unreleased] comes once, before every release"
                )
            found.append([None, {}])
            kind = None
        elif line.startswith("## "):
            released = RELEASED.match(line)
            if not released:
                raise ValueError(
                    f"{where}: a release is headed '## [X.Y.Z] - YYYY-MM-DD', not {line!r}"
                )
            try:
                date.fromisoformat(released[2])
            except ValueError:
                raise ValueError(f"{where}: {released[2]} isn't a date") from None
            if not found:
                raise ValueError(f"{where}: [Unreleased] comes before every release")
            found.append([released[1], {}])
            kind = None
        elif line.startswith("### "):
            sections = found[-1][1] if found else None
            name = line[4:]
            if sections is None or name not in KINDS:
                raise ValueError(
                    f"{where}: a release's changes are one of {', '.join(KINDS)}, not {name!r}"
                )
            if any(KINDS.index(name) <= KINDS.index(earlier) for earlier in sections):
                raise ValueError(
                    f"{where}: {name} comes once, in the order {', '.join(KINDS)}"
                )
            sections[name] = []
            kind = name
        elif line.startswith("- "):
            if kind is None:
                raise ValueError(
                    f"{where}: an entry belongs under one of {', '.join(KINDS)}"
                )
            found[-1][1][kind].append(line[2:])
        elif line.startswith("  ") and kind and found[-1][1][kind] and line.strip():
            found[-1][1][kind][-1] += " " + line.strip()
        elif found and line.strip() and not LINK.match(line):
            raise ValueError(f"{where}: neither a heading nor an entry: {line!r}")
    if not found:
        raise ValueError(f"has no {UNRELEASED} section")
    numbers = [tuple(map(int, version.split("."))) for version, _ in found[1:]]
    if numbers != sorted(set(numbers), reverse=True):
        raise ValueError("lists each release once, newest first")
    return found


def changelog_problem(version):
    """What is off with CHANGELOG.md for `version`, or None."""
    try:
        found = releases(CHANGELOG.read_text())
    except (OSError, ValueError) as error:
        return f"CHANGELOG.md {error}"
    if len(found) < 2 or found[1][0] != version:
        return f"CHANGELOG.md's newest release should be [{version}], as {SOURCE.relative_to(ROOT)} says"
    if not any(found[1][1].values()):
        return f"CHANGELOG.md's [{version}] lists no change"
    return None


def workspaces():
    return [
        FRONTEND / "package.json",
        *FRONTEND.glob("apps/*/package.json"),
        *FRONTEND.glob("packages/*/package.json"),
    ]


def packages():
    """Every package.json of the project's own, never one under node_modules."""
    return [*workspaces(), *ROOT.glob("e2e/*/package.json")]


def source_version():
    return DECLARED.search(SOURCE.read_text()).group(1)


def check():
    version = source_version()
    wrong = []
    for path in packages():
        carried = json.loads(path.read_text()).get("version")
        if carried != version:
            wrong.append(f"{path.relative_to(ROOT)}: {carried or 'no version'}")
    for line in wrong:
        print(line, file=sys.stderr)
    if wrong:
        print(
            f"each should say {version}, as {SOURCE.relative_to(ROOT)} does: python scripts/versions.py set {version}"
        )
    problem = changelog_problem(version)
    if problem:
        print(problem, file=sys.stderr)
    return 1 if wrong or problem else 0


def set_lock(lock_path, version, places):
    """A lock file records its own packages' versions too; `npm ci` refuses one that disagrees."""
    if not lock_path.exists():
        return
    lock = json.loads(lock_path.read_text())
    lock["version"] = version
    for place in places:
        if "version" in lock["packages"].get(place, {}):
            lock["packages"][place]["version"] = version
    lock_path.write_text(json.dumps(lock, indent=2) + "\n")


def set_version(version):
    if not RELEASE.match(version):
        print(f"{version!r} isn't a release number like 1.2.0", file=sys.stderr)
        return 1
    # Every file checked before any is written, so a refusal leaves none half-raised.
    lineless = [path for path in packages() if not CARRIED.search(path.read_text())]
    for path in lineless:
        print(f"{path.relative_to(ROOT)} has no version line to write", file=sys.stderr)
    if lineless:
        return 1
    try:
        found = releases(CHANGELOG.read_text())
    except (OSError, ValueError) as error:
        print(f"CHANGELOG.md {error}", file=sys.stderr)
        return 1
    if not any(found[0][1].values()):
        print(
            f"CHANGELOG.md's Unreleased lists no change to release as {version}",
            file=sys.stderr,
        )
        return 1
    newest = found[1][0] if len(found) > 1 else None
    if newest and tuple(map(int, version.split("."))) <= tuple(
        map(int, newest.split("."))
    ):
        print(f"{version} isn't past the newest release, {newest}", file=sys.stderr)
        return 1
    CHANGELOG.write_text(
        CHANGELOG.read_text().replace(
            UNRELEASED,
            f"{UNRELEASED}\n\n## [{version}] - {date.today().isoformat()}",
            1,
        )
    )
    SOURCE.write_text(DECLARED.sub(f'__version__ = "{version}"', SOURCE.read_text()))
    for path in packages():
        path.write_text(CARRIED.sub(rf'\g<1>"{version}"', path.read_text(), count=1))
    # The root package is the lock's "" entry; each workspace is under its own path.
    places = [
        "" if path.parent == FRONTEND else path.parent.relative_to(FRONTEND).as_posix()
        for path in workspaces()
    ]
    set_lock(FRONTEND / "package-lock.json", version, places)
    for path in ROOT.glob("e2e/*/package.json"):
        set_lock(path.parent / "package-lock.json", version, [""])
    return check()


def main(argv):
    if argv[:1] == ["check"] and len(argv) == 1:
        return check()
    if argv[:1] == ["set"] and len(argv) == 2:
        return set_version(argv[1])
    print(__doc__.strip(), file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
