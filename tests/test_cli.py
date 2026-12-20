import json
import os
import subprocess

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
    ],
)
def test_each_command_reaches_its_side(default, args, expected):
    assert expected in _cli(default, *args).stdout


def test_a_restore_stops_what_writes_to_the_database_and_brings_it_back(default):
    lines = _cli(default, "restore", "--to", "2026-12-20 14:05:00+00", "--from", "remote").stdout.splitlines()
    assert "stop" in lines[0] and "backend" in lines[0] and "database" in lines[0]
    assert "backup restore --to 2026-12-20\\ 14:05:00+00 --from remote" in lines[1]
    assert lines[2].endswith("docker compose up -d ")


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
