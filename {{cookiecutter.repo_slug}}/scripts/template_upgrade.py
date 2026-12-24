"""Fetches what a newer template release changes for this project, as a commit git can merge. See docs/upgrading.md.

    python scripts/template_upgrade.py 0.2.0
        [--answers FILE]      the answers this project was generated with (default: .template-answers.json); one of
                              cookiecutter's own replay files works too
        [--template SOURCE]   the template's repository, or a clone of it on this machine

Generates the project twice from the same answers, with the release in .template-version and with the one asked for,
and commits the second on top of the first. That commit is the template's own change, with none of this project's
code in it. It lands in this repository as refs/template/<release>; the working tree isn't touched.
Needs git and uv. Standard library only.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = "https://github.com/isik-kaplan/isik-template"
# Each release brings its own, so an upgrade must not hold them back. The icon is the project's file by now.
NOT_CARRIED = {
    "python_version",
    "node_version",
    "isik_version",
    "isikk_core_version",
    "icon",
}
# Made afresh by every generation, so it would show as a change of the template's.
RANDOM_LINE = re.compile(
    r'^[A-Z0-9_]+__OAUTH_PROVIDER__SIGNING_KEY="[^"]*"$', re.MULTILINE
)
VERSION = re.compile(r'"_template_version": "([^"]+)"')
GIT = [
    "git",
    "-c",
    "user.name=template",
    "-c",
    "user.email=template@localhost",
    "-c",
    "commit.gpgsign=false",
    "-c",
    "core.hooksPath=/dev/null",
]


def run(*command, cwd, **options):
    done = subprocess.run(
        command,
        cwd=cwd,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        **options,
    )
    if done.returncode:
        sys.exit(f"{' '.join(command[:4])} ... failed:\n{done.stdout}{done.stderr}")


def read_answers(path):
    answers = json.loads(path.read_text())
    answers = answers.get("cookiecutter", answers)
    return {
        name: value
        for name, value in answers.items()
        if name[0] != "_" and name not in NOT_CARRIED
    }


def commit_of(release, clone):
    """The template has no tags. A release is the newest commit of its version with nothing noted for the next one yet."""

    def read(*command):
        return subprocess.run(
            ["git", *command], cwd=clone, capture_output=True, text=True
        ).stdout

    # Not HEAD, which is the release generated last.
    for candidate in read("rev-list", "origin/HEAD").split():
        version = VERSION.search(read("show", f"{candidate}:cookiecutter.json"))
        if version is None or version[1] != release:
            continue
        _, _, notes = read("show", f"{candidate}:CHANGELOG.md").partition(
            "## [Unreleased]\n"
        )
        if not notes.partition("\n## [")[0].strip():
            return candidate
    sys.exit(f"The template has no release {release}: its CHANGELOG.md lists them.")


def generate(clone, release, answers, into):
    run(
        *("git", "checkout", "--quiet", "--force", commit_of(release, clone)),
        cwd=clone,
    )
    into.mkdir()
    given = [
        f"{name}={str(value).lower() if isinstance(value, bool) else value}"
        for name, value in answers.items()
    ]
    # The lock files are the project's to make, and the replay file is somebody's on this machine.
    config = into.parent / "cookiecutter.json"
    config.write_text(json.dumps({"replay_dir": str(into.parent / "replay")}))
    run(
        *(
            "uvx",
            "cookiecutter",
            "--no-input",
            "--config-file",
            str(config),
            "--output-dir",
            str(into),
        ),
        *(str(clone), *given),
        cwd=into,
        env={**os.environ, "ISIK_TEMPLATE_SKIP_LOCKFILES": "1"},
    )
    (made,) = into.iterdir()
    shutil.rmtree(made / ".git")
    return made


def commit(tree, release, repository):
    """`tree` as the next commit of `repository`, in place of whatever it held."""
    shutil.move(repository / ".git", tree / ".git")
    run(*GIT, "add", "--all", cwd=tree)
    run(*GIT, "commit", "--quiet", "--message", f"Template {release}", cwd=tree)
    run(*GIT, "branch", f"release-{release}", cwd=tree)
    return tree


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("release")
    parser.add_argument("--answers", type=Path, default=ROOT / ".template-answers.json")
    parser.add_argument("--template", default=TEMPLATE)
    asked = parser.parse_args()
    current, wanted = (
        (ROOT / ".template-version").read_text().strip(),
        asked.release.removeprefix("v"),
    )
    if current == wanted:
        sys.exit(f"This project is at {current} already.")
    if not asked.answers.exists():
        sys.exit(f"{asked.answers} isn't there: docs/upgrading.md says how to make it.")
    answers = read_answers(asked.answers)
    local = Path(asked.template)
    template = str(local.resolve()) if local.exists() else asked.template

    with tempfile.TemporaryDirectory() as directory:
        work = Path(directory)
        run("git", "clone", "--quiet", template, "template", cwd=work)
        old = generate(work / "template", current, answers, work / "old")
        new = generate(work / "template", wanted, answers, work / "new")

        if key := RANDOM_LINE.search((old / ".env.example").read_text()):
            example = new / ".env.example"
            example.write_text(
                RANDOM_LINE.sub(lambda _: key.group(), example.read_text())
            )
        added = set(json.loads((new / ".template-answers.json").read_text())) - set(
            answers
        )

        repository = work / "repository"
        repository.mkdir()
        run("git", "init", "--quiet", cwd=repository)
        repository = commit(new, wanted, commit(old, current, repository))
        refs = [
            f"+release-{release}:refs/template/{release}"
            for release in (current, wanted)
        ]
        run("git", "fetch", "--quiet", "--no-tags", str(repository), *refs, cwd=ROOT)

    if added:
        print(
            f"Questions {wanted} asks that this project never answered, given their defaults: {', '.join(added)}"
        )
    print(f"See it:    git diff --stat refs/template/{current} refs/template/{wanted}")
    print(f"Apply it:  git cherry-pick --no-commit refs/template/{wanted}")


if __name__ == "__main__":
    main()
