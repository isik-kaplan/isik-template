"""The shard map, asserted against the filesystem: a split that quietly stops mutating whatever was added
last fails here rather than going unnoticed."""

import json

import pytest

from scripts import mutation_shards


def test_every_file_that_produces_mutants_is_in_exactly_one_shard():
    owned = mutation_shards.owned()
    listed = [path for paths in owned.values() for path in paths]

    assert sorted(listed) == sorted(mutation_shards.files_that_produce_mutants())
    assert len(listed) == len(set(listed))


def test_a_file_belongs_to_the_first_shard_that_names_it_and_the_last_takes_the_rest(monkeypatch):
    monkeypatch.setattr(
        mutation_shards, "SHARDS", {"api": ["apps/users/api/*"], "users": ["apps/users/*"], "rest": ["*"]}
    )

    assert [
        mutation_shards.owner(path)
        for path in ("apps/users/api/viewsets/user.py", "apps/users/names.py", "apps/common/links.py")
    ] == ["api", "users", "rest"]


def test_a_shard_the_project_has_nothing_for_is_left_out(monkeypatch):
    monkeypatch.setattr(mutation_shards, "SHARDS", {"nowhere": ["apps/nowhere/*"], "rest": ["*"]})

    assert list(mutation_shards.owned()) == ["rest"]


def test_the_config_does_not_claim_to_set_max_children():
    """`--max-children` is a flag on `mutmut run`, not a config key, and mutmut drops keys it does not
    recognize without a word - so a config that sets it would read as a guarantee it is not."""
    assert "max_children" not in mutation_shards._mutmut_config()


def _scoped_pyproject(tmp_path, monkeypatch, body='[tool.mutmut]\nsource_paths = ["apps"]\n'):
    """The script writes into pyproject.toml, so the tests get one of their own."""
    path = tmp_path / "pyproject.toml"
    path.write_text(body)
    monkeypatch.setattr(mutation_shards, "PYPROJECT", path)
    monkeypatch.setattr(mutation_shards, "owned", lambda: {"two": ["apps/first.py", "apps/second.py"], "one": ["x.py"]})
    return path


def test_selecting_a_shard_writes_the_whole_block(tmp_path, monkeypatch):
    """The entire rewritten file: a membership check reads the paths as present however they are joined,
    and the separator is what makes this TOML."""
    path = _scoped_pyproject(tmp_path, monkeypatch)

    mutation_shards.write_shard("two")

    assert path.read_text() == (
        "[tool.mutmut]\n"
        f"{mutation_shards.BEGIN}\n"
        "# shard: two\n"
        "only_mutate = [\n"
        '    "apps/first.py",\n'
        '    "apps/second.py",\n'
        "]\n"
        f"{mutation_shards.END}\n"
        'source_paths = ["apps"]\n'
    )


def test_selecting_another_shard_replaces_the_first(tmp_path, monkeypatch):
    """Two blocks would leave mutmut reading whichever it parsed last, silently."""
    path = _scoped_pyproject(tmp_path, monkeypatch)

    mutation_shards.write_shard("two")
    mutation_shards.write_shard("one")

    assert path.read_text().count(mutation_shards.BEGIN) == 1
    assert "# shard: one" in path.read_text()


def test_clearing_removes_the_block_and_leaves_an_unscoped_file_alone(tmp_path, monkeypatch):
    path = _scoped_pyproject(tmp_path, monkeypatch)
    before = path.read_text()
    mutation_shards.write_shard("two")

    mutation_shards.write_shard(None)
    mutation_shards.write_shard(None)

    assert path.read_text() == before


def test_the_block_goes_into_the_table_and_not_into_a_line_that_merely_names_it(tmp_path, monkeypatch):
    path = _scoped_pyproject(
        tmp_path, monkeypatch, body='[tool.mutmut]\nsource_paths = ["apps"]\n# see [tool.mutmut]\n'
    )

    mutation_shards.write_shard("two")

    assert path.read_text().count(mutation_shards.BEGIN) == 1


@pytest.mark.parametrize("tail", ['source_paths = ["apps"]\n', "  # an indented comment\n", "XDIST = 1\n"])
def test_removing_the_block_takes_back_the_newline_it_wrote_and_no_other_character(tail):
    """A wider strip eats the first characters of whatever line followed, and pyproject.toml stops parsing."""
    text = f"[tool.mutmut]\n{mutation_shards.BEGIN}\nonly_mutate = []\n{mutation_shards.END}\n{tail}"

    assert mutation_shards._without_the_block(text) == f"[tool.mutmut]\n{tail}"


def test_it_scopes_and_clears_from_the_command_line(tmp_path, monkeypatch, capsys):
    path = _scoped_pyproject(tmp_path, monkeypatch)

    assert mutation_shards.main(["one"]) == 0
    assert capsys.readouterr().out == "scoped to one (1 files). rm -rf mutants before running.\n"
    assert '"x.py"' in path.read_text()
    assert mutation_shards.main(["--clear"]) == 0
    assert capsys.readouterr().out == "only_mutate cleared - the next run mutates everything. rm -rf mutants first.\n"
    assert "only_mutate" not in path.read_text()


def test_it_emits_the_shards_this_project_has_as_json(tmp_path, monkeypatch, capsys):
    """CI builds its job matrix from this, so a name missing here is a shard nothing ever runs."""
    _scoped_pyproject(tmp_path, monkeypatch)

    assert mutation_shards.main(["--json"]) == 0
    assert json.loads(capsys.readouterr().out) == ["two", "one"]


def test_a_shard_this_project_lacks_is_refused(tmp_path, monkeypatch, capsys):
    _scoped_pyproject(tmp_path, monkeypatch)

    assert mutation_shards.main(["nope"]) == 2
    assert capsys.readouterr().out == "no shard 'nope' in this project. one of: two, one\n"


@pytest.mark.parametrize("argv", [[], ["a", "b"]])
def test_it_needs_exactly_one_argument(argv, capsys):
    """The docstring rather than a terse usage line: why `rm -rf mutants` is mandatory lives there."""
    assert mutation_shards.main(argv) == 2
    assert "rm -rf mutants" in capsys.readouterr().out
