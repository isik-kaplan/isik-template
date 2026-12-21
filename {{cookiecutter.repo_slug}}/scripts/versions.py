"""One version for the whole project: the backend's __version__, which every package.json carries too, and
CHANGELOG.md (for developers) and RELEASE_NOTES/<language>.md (for the people using it) say what is in it.

    python scripts/versions.py check       fails, naming each file, while one differs or the notes are off
    python scripts/versions.py set 1.2.0   writes it everywhere, the lock files' own entries included, and makes
                                           the changelog's and notes' Unreleased entries that release

The mobile app reads its package.json's, so a store build shows it too. Stores' build numbers (ios.buildNumber,
android.versionCode in app.config.ts) are raised per upload instead, and stay out of this.
"""

import json
import re
import sys
from datetime import date
from pathlib import Path

from isik.changelog import ChangelogError, problems, release_all


ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "{{ cookiecutter.project_slug }}" / "{{ cookiecutter.project_slug }}" / "__init__.py"
FRONTEND = ROOT / "{{ cookiecutter.project_slug }}-frontend"
DECLARED = re.compile(r'^__version__ = "([^"]*)"$', re.MULTILINE)
CARRIED = re.compile(r'^(  "version": )"[^"]*"', re.MULTILINE)
# Only release numbers: what npm accepts as a version, and what a store shows.
RELEASE = re.compile(r"^\d+\.\d+\.\d+$")
CHANGELOG = ROOT / "CHANGELOG.md"
# Inside the backend's build context, since the backend serves them.
NOTES = ROOT / "{{ cookiecutter.project_slug }}" / "RELEASE_NOTES"


def read_notes():
    """The changelog's text, and each language's notes by its code."""
    return CHANGELOG.read_text(), {
        path.stem: path.read_text() for path in sorted(NOTES.glob("*.md"))
    }


def changelog_problems(version):
    try:
        changelog, notes = read_notes()
    except OSError as error:
        return [str(error)]
    return problems(changelog, notes, version)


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
    problem = changelog_problems(version)
    for line in problem:
        print(line, file=sys.stderr)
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
        changelog, notes = release_all(*read_notes(), version, date.today())
    except (OSError, ChangelogError) as error:
        print(error, file=sys.stderr)
        return 1
    CHANGELOG.write_text(changelog)
    for language, text in notes.items():
        (NOTES / f"{language}.md").write_text(text)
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
