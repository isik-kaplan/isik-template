import json
import re
import tomllib
from pathlib import Path

from conftest import load_context


ROOT = Path(__file__).parent.parent
VERSION = tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]["version"]


def test_the_version_is_one_everywhere_and_the_changelogs_latest():
    released = re.findall(r"^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}$", (ROOT / "CHANGELOG.md").read_text(), re.M)

    assert json.loads((ROOT / "cookiecutter.json").read_text())["_template_version"] == VERSION
    assert released[0] == VERSION
    assert released == sorted(released, key=lambda each: [int(part) for part in each.split(".")], reverse=True)


def test_a_generated_project_says_which_release_it_came_from(cookies):
    result = cookies.bake(extra_context=load_context("default"))

    assert result.exit_code == 0, result.exception
    assert (result.project_path / ".template-version").read_text() == f"{VERSION}\n"
