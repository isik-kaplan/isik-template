import datetime
import json
import os
import shutil
import subprocess
import sys

import pytest
from conftest import load_context


def _cli(result, *args):
    """The project's command, printing what it would run rather than running it."""
    path = result.project_path / "bin" / result.context["repo_slug"]
    env = {**os.environ, "DRY_RUN": "1"}
    return subprocess.run([path, *args], cwd=result.project_path, capture_output=True, text=True, env=env, check=True)


@pytest.fixture(scope="module")
def default(cookies_session):
    result = cookies_session.bake(extra_context=load_context("default"))
    assert result.exit_code == 0
    (result.project_path / ".env").write_text((result.project_path / ".env.example").read_text())
    return result


def test_the_command_is_named_after_the_project_and_runs_as_is(default):
    path = default.project_path / "bin" / default.context["repo_slug"]
    assert os.access(path, os.X_OK)
    assert f"Usage: {default.context['repo_slug']} <command>" in _cli(default, "help").stdout


@pytest.mark.parametrize(
    ("args", "expected"),
    [
        (["up"], "docker compose up -d"),
        (["status"], "docker compose ps --all"),
        (["migrate"], "python manage.py migrate"),
        (["manage", "check", "--deploy"], "python manage.py check --deploy"),
        # Not one of its own: a management command.
        (["remove_unverified_accounts"], "python manage.py remove_unverified_accounts"),
        (["backup", "now", "--full"], "exec -T backup backup now --full"),
        (["test", "backend"], "docker compose run --rm backend python -m pytest"),
        (["web", "dev"], "npm run dev"),
        (["mobile", "ios"], "npm run ios"),
        (["publish", "ios", "--until", "build"], "npx isikk-release ios --until build --config release.config.json"),
        (["version"], "scripts/versions.py check"),
        (["version", "1.2.0"], "scripts/versions.py set 1.2.0"),
    ],
)
def test_each_command_reaches_its_side(default, args, expected):
    assert expected in _cli(default, *args).stdout


def test_a_restore_stops_what_writes_to_the_database_and_brings_it_back(default):
    lines = _cli(default, "restore", "--to", "2026-12-20 14:05:00+00", "--from", "remote").stdout.splitlines()
    assert "stop" in lines[0] and "backend" in lines[0] and "database" in lines[0]
    assert "backup restore --to 2026-12-20\\ 14:05:00+00 --from remote" in lines[1]
    assert lines[2].endswith("docker compose up -d ")


def test_down_takes_the_volumes_without_a_name_along_unless_told_what_to_do(default):
    lines = _cli(default, "down").stdout.splitlines()
    assert [line.split("docker compose ")[1].strip() for line in lines] == ["rm --stop --force --volumes", "down"]

    (line,) = _cli(default, "down", "backend").stdout.splitlines()
    assert line.strip().endswith("docker compose down backend")


def test_without_the_mobile_app_there_is_no_mobile_command(cookies):
    result = cookies.bake(extra_context=load_context("minimal"))
    assert result.exit_code == 0
    assert "mobile ios" not in _cli(result, "help").stdout
    assert "publish" not in _cli(result, "help").stdout


def test_the_release_config_names_the_app_and_its_secrets(default):
    config = json.loads(
        (
            default.project_path
            / f"{default.context['project_slug']}-frontend"
            / "apps"
            / "mobile"
            / "release.config.json"
        ).read_text()
    )
    assert config["app"] == "."
    assert config["credentials"]["service"] == f"{default.context['repo_slug']}-release"
    assert f"{default.context['app_id']}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION" in config["android"]["permissions"]


@pytest.fixture
def project(default, tmp_path):
    """A copy of the baked project, without what npm and uv installed, for a test that writes to it."""
    copy = tmp_path / "project"
    shutil.copytree(default.project_path, copy, ignore=shutil.ignore_patterns("node_modules", ".venv"))
    return copy


def _versions(project, *args):
    return subprocess.run(
        [sys.executable, project / "scripts" / "versions.py", *args], capture_output=True, text=True, check=False
    )


def _carried(project):
    """Each package.json's version, by its path in the project."""
    return {
        str(path.relative_to(project)): json.loads(path.read_text()).get("version")
        for path in project.rglob("package.json")
        if "node_modules" not in path.parts
    }


def test_a_fresh_project_carries_one_version_everywhere(project):
    assert _versions(project, "check").returncode == 0
    assert set(_carried(project).values()) == {"0.1.0"}


def _changelog(project):
    return project / "CHANGELOG.md"


def _notes(project, language="en"):
    return next(project.glob(f"*/RELEASE_NOTES/{language}.md"))


def _note(project, entry="### Fixed\n\n- Sign-in remembers you again.", note="- Sign-in remembers you again."):
    """Note a change under Unreleased, for developers and for the people using it, as a commit would."""
    for path, text in ((_changelog(project), entry), (_notes(project), note)):
        if text:
            path.write_text(path.read_text().replace("## [Unreleased]", f"## [Unreleased]\n\n{text}", 1))


def test_setting_a_version_raises_every_package_its_lock_entries_and_the_backend(default, project):
    slug = default.context["project_slug"]
    _note(project)
    assert _versions(project, "set", "2.3.4").returncode == 0

    assert set(_carried(project).values()) == {"2.3.4"}
    assert '__version__ = "2.3.4"' in (project / slug / slug / "__init__.py").read_text()
    lock = json.loads((project / f"{slug}-frontend" / "package-lock.json").read_text())
    workspaces = [place for place in lock["packages"] if "node_modules" not in place]
    assert {lock["packages"][place]["version"] for place in workspaces} == {"2.3.4"}
    assert _versions(project, "check").returncode == 0


def test_a_package_left_behind_fails_the_check_by_name(default, project):
    web = project / f"{default.context['project_slug']}-frontend" / "apps" / "web" / "package.json"
    web.write_text(web.read_text().replace('"version": "0.1.0"', '"version": "0.0.9"'))

    checked = _versions(project, "check")

    assert checked.returncode == 1
    assert f"{default.context['project_slug']}-frontend/apps/web/package.json: 0.0.9" in checked.stderr


@pytest.mark.parametrize("version", ["1.2", "v1.2.0", "1.2.0-rc1"])
def test_only_a_release_number_is_written_and_a_refusal_writes_nothing(project, version):
    before = _carried(project)

    assert _versions(project, "set", version).returncode == 1
    assert _carried(project) == before


def test_setting_a_version_releases_the_unreleased_changes_and_notes_today_and_opens_fresh_ones(project):
    _note(project)

    assert _versions(project, "set", "0.2.0").returncode == 0

    today = datetime.date.today().isoformat()
    changelog = _changelog(project).read_text()
    assert (
        f"## [Unreleased]\n\n## [0.2.0] - {today}\n\n### Fixed\n\n- Sign-in remembers you again.\n\n## [0.1.0]"
        in changelog
    )
    notes = _notes(project).read_text()
    assert f"## [Unreleased]\n\n## [0.2.0] - {today}\n\n- Sign-in remembers you again.\n\n## [0.1.0]" in notes
    assert _versions(project, "check").returncode == 0


@pytest.mark.parametrize(
    ("version", "entry", "note"),
    [
        ("0.2.0", "", ""),
        ("0.2.0", "### Fixed\n\n- Faster.", ""),
        ("0.2.0", "", "- Faster."),
        ("0.1.0", "### Fixed\n\n- Faster.", "- Faster."),
    ],
    ids=["nothing new", "nothing for users", "nothing for developers", "not a newer number"],
)
def test_a_release_needs_something_new_for_both_and_a_newer_number_and_a_refusal_writes_nothing(
    project, version, entry, note
):
    _note(project, entry, note)
    before = (_changelog(project).read_text(), _notes(project).read_text(), _carried(project))

    assert _versions(project, "set", version).returncode == 1
    assert (_changelog(project).read_text(), _notes(project).read_text(), _carried(project)) == before


@pytest.mark.parametrize(
    ("file", "change"),
    [
        ("CHANGELOG.md", ("## [0.1.0]", "## 0.1.0")),
        ("CHANGELOG.md", ("### Added", "### New")),
        ("CHANGELOG.md", ("### Added\n\n- The first release.", "### Added")),
        ("RELEASE_NOTES/en.md", ("- The first release.", "")),
        ("RELEASE_NOTES/en.md", ("## [0.1.0] - ", "## [0.1.0] - 1999-01-01 ")),
        ("RELEASE_NOTES/en.md", ("- The first release.", "- " + "Long. " * 90)),
    ],
    ids=["heading", "kind", "empty release", "empty notes", "out of step", "too long for a store"],
)
def test_a_changelog_or_notes_that_are_off_fail_the_check_naming_the_file(project, file, change):
    path = _changelog(project) if file == "CHANGELOG.md" else _notes(project)
    path.write_text(path.read_text().replace(*change, 1))

    checked = _versions(project, "check")

    assert checked.returncode == 1
    assert file in checked.stderr


def test_a_translation_is_checked_and_released_with_the_rest(project):
    german = _notes(project).parent / "de.md"
    german.write_text(_notes(project).read_text().replace("- The first release.", "- Die erste Version."))
    assert _versions(project, "check").returncode == 0

    _note(project)
    assert _versions(project, "set", "0.2.0").returncode == 1
    assert "de.md" in _versions(project, "set", "0.2.0").stderr

    german.write_text(german.read_text().replace("## [Unreleased]", "## [Unreleased]\n\n- Schneller.", 1))
    assert _versions(project, "set", "0.2.0").returncode == 0
    assert "## [0.2.0]" in german.read_text()
