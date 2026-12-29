import os
import shutil
import subprocess
import sys

import pytest
from conftest import load_context


# Every context the sandbox run doesn't bake; with "default" they cover every pair of service answers.
pytestmark = [
    pytest.mark.skipif(shutil.which("docker") is None, reason="docker not available"),
    # Only the backend image is built, which needs uv.lock and not the frontend's npm install.
    pytest.mark.usefixtures("skip_lockfile_generation"),
]

CONTEXTS = ["minimal", "self-tls", "disk-self-tls", "disk-redis", "garage-self-tls", "excluded"]


def _reclaim_ownership(project_path):
    """The backend image writes the bind-mounted bake as root, which pytest-cookies' teardown can't remove."""
    if sys.platform == "darwin":
        # Docker Desktop writes as whoever runs it, and takes many minutes over a bake's files.
        return
    owner = f"{os.getuid()}:{os.getgid()}"
    subprocess.run(
        ["docker", "run", "--rm", "-v", f"{project_path}:/x", "alpine", "chown", "-R", owner, "/x"],
        capture_output=True,
    )


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_the_backend_suite_passes(cookies, context_name):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0
    run_backend_suite(result)


def run_backend_suite(result):
    """Migrations, the deploy check and the whole suite at its coverage gate, as the generated CI runs them."""
    project_path = result.project_path
    prefix = result.context["config_prefix"]
    subprocess.run(["uv", "lock"], cwd=project_path / result.context["project_slug"], check=True)
    shutil.copy(project_path / ".env.example", project_path / ".env")
    env = {**os.environ, "COMPOSE_PROJECT_NAME": f"{project_path.name}-backend"}

    def compose(*args):
        proc = subprocess.run(["docker", "compose", *args], cwd=project_path, env=env, capture_output=True, text=True)
        assert proc.returncode == 0, f"docker compose {' '.join(args)}\n{proc.stdout[-8000:]}\n{proc.stderr[-8000:]}"

    # Garage always, and the cache its profiles run, as the generated CI starts them.
    listed = subprocess.run(
        ["docker", "compose", "config", "--services"], cwd=project_path, env=env, capture_output=True, text=True
    )
    services = ["database", "storage", *(name for name in listed.stdout.split() if name == "cache")]
    try:
        compose("build", "backend")
        compose("up", "-d", "--wait", "--wait-timeout", "90", *services)
        compose("run", "--rm", "--no-deps", "backend", "python", "manage.py", "migrate")
        compose("run", "--rm", "--no-deps", "backend", "python", "manage.py", "makemigrations", "--check", "--dry-run")
        # A deployment sets these; empty, isik.E024 refuses to start the texting backend DEBUG off picks.
        stand_ins = []
        if result.context["phone"] != "excluded" and result.context["sms"] == "twilio":
            stand_ins = [
                "-e", f"{prefix}__SMS__TWILIO__ACCOUNT_SID=AC{'0' * 32}",
                "-e", f"{prefix}__SMS__TWILIO__AUTH_TOKEN={'0' * 32}",
                "-e", f"{prefix}__SMS__TWILIO__FROM=+15005550006",
            ]  # fmt: skip
        # With DEBUG off, SOCIAL_LOGIN__ONLY refuses to start with no provider.
        if result.context["social_login_only"]:
            stand_ins += ["-e", f"{prefix}__SOCIAL_LOGIN__PROVIDERS=github"]
        compose(
            "run", "--rm", "--no-deps", "-e", f"{prefix}__DEBUG=false", "-e", f"{prefix}__CREDENTIAL_KEY=ci",
            *stand_ins, "backend",
            "python", "manage.py", "check", "--deploy", "--fail-level", "WARNING",
        )  # fmt: skip
        compose("run", "--rm", "--no-deps", "backend", "python", "-m", "pytest")
    finally:
        # Every profile: a plain down leaves the local storage and its network running.
        subprocess.run(
            ["docker", "compose", "--profile", "*", "down", "-v"], cwd=project_path, env=env, capture_output=True
        )
        _reclaim_ownership(project_path)
