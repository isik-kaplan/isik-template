import json
import sys
from pathlib import Path

import yaml


sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import bake_combinations as combos  # noqa: E402


ROWS, FOR_CI = combos.pairwise()


def _choices():
    answers = json.loads((combos.ROOT / "cookiecutter.json").read_text())
    choices = {name: value for name, value in answers.items() if isinstance(value, list) and not name.startswith("_")}
    return {**choices, **{name: [False, True] for name, value in answers.items() if isinstance(value, bool)}}


def test_every_row_is_a_bake_the_hook_accepts():
    assert all(combos.valid(row) for row in ROWS)


def test_every_answer_meets_every_other_it_may():
    met = set().union(*(combos._pairs_met(row) for row in ROWS))

    assert met >= combos._possible_pairs()
    assert {axis.name for axis in combos.AXES} == {
        name for name, values in _choices().items() if len(values) > 1
    } - set(combos.LEFT_OUT), "every answer with a choice is paired, or left out saying why"


def test_the_rows_ci_bakes_meet_every_pair_of_code_shapes_and_every_answer():
    needs = set().union(*(combos._ci_needs(row) for row in ROWS[:FOR_CI]))

    assert needs >= combos._possible_ci_needs()


def test_providers_only_sign_in_never_meets_sign_in_without_providers():
    assert (("social_login", "excluded"), ("social_login_only", True)) not in combos._possible_pairs()


def test_the_doc_is_what_the_answers_generate():
    assert combos.DOC.read_text() == combos.render(), "run: uv run python scripts/bake_combinations.py"


def test_ci_unit_tests_the_marked_rows_and_the_excluded_bake():
    ci = yaml.safe_load((combos.ROOT / ".github" / "workflows" / "ci.yml").read_text())

    assert ci["jobs"]["unit-suites"]["strategy"]["matrix"]["context"] == ["excluded", *combos.ci_ids()]
