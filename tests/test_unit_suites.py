import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from conftest import load_context
from test_backend import run_backend_suite


sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import bake_combinations as combos  # noqa: E402


# The bakes CI unit-tests: the excluded one, and the pairwise rows docs/bake-combinations.md marks.
pytestmark = pytest.mark.skipif(shutil.which("docker") is None, reason="docker not available")


def _context(name):
    return load_context(name) if name == "excluded" else combos.context(int(name.rsplit("-", 1)[1]) - 1)


@pytest.mark.parametrize("name", ["excluded", *combos.ci_ids()])
def test_the_unit_suites_pass(cookies, name):
    """Backend, web and mobile unit suites, each at its coverage gate: each bake leaves out different code."""
    result = cookies.bake(extra_context=_context(name))
    assert result.exit_code == 0, result.exception
    run_backend_suite(result)
    frontend = result.project_path / f"{result.context['project_slug']}-frontend"
    image = f"{result.context['repo_slug']}-frontend-test"

    def run(*args, cwd=frontend):
        proc = subprocess.run(args, cwd=cwd, capture_output=True, text=True, env=os.environ)
        assert proc.returncode == 0, f"{' '.join(args)}\n{proc.stdout[-8000:]}\n{proc.stderr[-8000:]}"

    run("docker", "build", "-f", "apps/web/Dockerfile", "--target", "tester", "-t", image, ".")
    run("docker", "run", "--rm", image)
    if result.context["include_mobile"]:
        run("npm", "ci")
        run("npm", "run", "build:packages")
        run("npm", "run", "lint:types", cwd=frontend / "apps" / "mobile")
        run("npm", "run", "test", cwd=frontend / "apps" / "mobile")
