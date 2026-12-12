import shutil
import subprocess

import pytest
from conftest import load_context


# "minimal": no mobile workspace, fewer packages to resolve.
pytestmark = pytest.mark.skipif(
    shutil.which("uv") is None or shutil.which("npm") is None,
    reason="uv or npm not available",
)


def test_bake_generates_lock_files(cookies):
    result = cookies.bake(extra_context=load_context("minimal"))
    assert result.exit_code == 0

    project_slug = result.context["project_slug"]
    uv_lock = result.project_path / project_slug / "uv.lock"
    package_lock = result.project_path / f"{project_slug}-frontend" / "package-lock.json"

    assert uv_lock.is_file()
    assert package_lock.is_file()


def test_bake_leaves_no_strings_for_what_it_left_out(cookies):
    result = cookies.bake(extra_context=load_context("excluded"))
    assert result.exit_code == 0

    frontend = result.project_path / f"{result.context['project_slug']}-frontend"
    check = subprocess.run(
        ["npm", "run", "--silent", "lint:translation-keys"], cwd=frontend, capture_output=True, text=True
    )
    assert check.returncode == 0, check.stdout + check.stderr
