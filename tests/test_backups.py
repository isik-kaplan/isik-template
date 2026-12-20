import os
import shutil
import subprocess
import time

import pytest
from conftest import load_context


pytestmark = pytest.mark.skipif(shutil.which("docker") is None, reason="docker not available")

# The remote, as a second directory: the same repo-2 code path as s3's, encryption included, with no network.
OVERRIDE = """
services:
  database:
    volumes: [remote:/remote]
  backup:
    volumes: [remote:/remote]
volumes:
  remote:
"""


def _compose(project_path, *args, check=True):
    result = subprocess.run(
        ["docker", "compose", "-f", "docker-compose.yml", "-f", "backup-drill.yml", *args],
        cwd=project_path,
        capture_output=True,
        text=True,
    )
    if check:
        assert result.returncode == 0, f"{' '.join(args)}\n{result.stdout}\n{result.stderr}"
    return result


def _sql(project_path, slug, sql):
    # .env.example names the database and its user after the project.
    out = _compose(project_path, "exec", "-T", "database", "psql", "-U", slug, "-d", slug, "-Atqc", sql)
    return out.stdout.strip()


def _restore(project_path, *args):
    _compose(project_path, "stop", "backup", "database")
    _compose(project_path, "run", "--rm", "--no-deps", "backup", "backup", "restore", *args)
    _compose(project_path, "up", "-d", "--wait", "database")


def test_a_backup_restores_to_its_latest_state_and_to_a_moment_from_either_repo(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0
    project_path = result.project_path
    prefix = result.context["config_prefix"]
    slug = result.context["project_slug"]
    env = (project_path / ".env.example").read_text() + (
        f"\n{prefix}__BACKUP__ENABLED=true\n"
        f"{prefix}__BACKUP__REMOTE__TYPE=posix\n"
        f"{prefix}__BACKUP__REMOTE__PATH=/remote\n"
        f"{prefix}__BACKUP__REMOTE__PASSPHRASE=drill-passphrase\n"
        # Its own volumes, and none of another bake's.
        f"COMPOSE_PROJECT_NAME=backup-drill-{os.getpid()}\n"
    )
    (project_path / ".env").write_text(env)
    (project_path / "backup-drill.yml").write_text(OVERRIDE)

    try:
        _compose(project_path, "build", "database")
        # A fresh volume is root's; the image's own repo directory is postgres's, but /remote isn't in it.
        _compose(project_path, "run", "--rm", "--no-deps", "--user", "root", "backup", "chown", "postgres", "/remote")
        # Healthy once both repos hold a full backup.
        _compose(project_path, "up", "-d", "--wait", "--wait-timeout", "600", "database", "backup")

        _sql(project_path, slug, "create table drill (n int); insert into drill values (1)")
        moment = _sql(project_path, slug, "select now()")
        time.sleep(2)
        _sql(project_path, slug, "insert into drill values (2)")
        # Switches WAL and waits for both repos to hold it.
        _compose(project_path, "exec", "-T", "backup", "backup", "pgbackrest", "check")

        _restore(project_path)
        assert _sql(project_path, slug, "select n from drill order by n") == "1\n2"

        _restore(project_path, "--from", "remote", "--to", moment)
        assert _sql(project_path, slug, "select n from drill order by n") == "1"
    finally:
        _compose(project_path, "down", "-v", check=False)
