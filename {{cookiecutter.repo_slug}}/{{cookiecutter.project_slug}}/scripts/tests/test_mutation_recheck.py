"""Which registry entries a re-check runs, against which tests, and what it records for next time."""

import json

from scripts import mutation_recheck


NAME = "apps.m.x_f__mutmut__0123456789ab"
FUNCTION = "apps.m.x_f"
TEST_A, TEST_B = "apps/m/tests/test_a.py::test_a", "apps/m/tests/test_b.py::test_b"


def _stats(tests=(TEST_A,), function_hash="h1"):
    return {
        "tests_by_mangled_function_name": {FUNCTION: list(tests)},
        "function_hashes": {FUNCTION: function_hash},
        "duration_by_test": {TEST_A: 2.0, TEST_B: 3.0},
    }


def _proven(tests=(TEST_A,), function_hash="h1", hashes=None):
    return {
        "version": mutation_recheck.LEDGER_VERSION,
        "hashes": {"apps/m/tests/test_a.py": "t1"} if hashes is None else hashes,
        "entries": {NAME: {"function": function_hash, "tests": list(tests)}},
    }


def test_an_entry_never_proven_here_runs_its_whole_traced_set():
    work, trusted = mutation_recheck.plan({NAME}, _stats((TEST_A, TEST_B)), {}, None)

    assert (work, trusted) == ({NAME: [TEST_A, TEST_B]}, set())


def test_an_entry_nothing_moved_since_it_was_proven_is_not_run():
    current = {"apps/m/tests/test_a.py": "t1"}

    assert mutation_recheck.plan({NAME}, _stats(), current, _proven()) == ({}, set())


def test_a_changed_function_runs_the_whole_set_again():
    work, _ = mutation_recheck.plan({NAME}, _stats(function_hash="h2"), {"apps/m/tests/test_a.py": "t1"}, _proven())

    assert work == {NAME: [TEST_A]}


def test_only_a_test_the_set_gained_runs():
    work, _ = mutation_recheck.plan({NAME}, _stats((TEST_A, TEST_B)), {"apps/m/tests/test_a.py": "t1"}, _proven())

    assert work == {NAME: [TEST_B]}


def test_a_changed_test_in_the_set_runs():
    work, _ = mutation_recheck.plan({NAME}, _stats(), {"apps/m/tests/test_a.py": "t2"}, _proven())

    assert work == {NAME: [TEST_A]}


def test_an_entry_no_test_reaches_is_trusted_rather_than_handed_the_whole_suite():
    work, trusted = mutation_recheck.plan({NAME}, _stats(tests=()), {}, None)

    assert (work, trusted) == ({}, {NAME})


def test_a_ledger_from_another_version_is_not_read(tmp_path):
    ledger = tmp_path / ".recheck.json"
    ledger.write_text(json.dumps({**_proven(), "version": mutation_recheck.LEDGER_VERSION + 1}))

    assert mutation_recheck.read_ledger(ledger) is None
    assert mutation_recheck.read_ledger(tmp_path / "absent.json") is None


def test_what_a_test_now_kills_is_left_unrecorded_so_the_next_pass_runs_it_again():
    names = {NAME, "apps.m.x_f__mutmut__ba9876543210", "apps.m.x_f__mutmut__aaaaaaaaaaaa"}
    standing = {
        NAME: mutation_recheck.SURVIVED,
        "apps.m.x_f__mutmut__ba9876543210": mutation_recheck.KILLED,
        "apps.m.x_f__mutmut__aaaaaaaaaaaa": mutation_recheck.EXHAUSTED,
    }

    stamped = mutation_recheck.stamp(names, _stats(), {"apps/m/tests/test_a.py": "t1"}, standing)

    assert sorted(stamped["entries"]) == [NAME, "apps.m.x_f__mutmut__aaaaaaaaaaaa"]
    assert stamped["entries"][NAME] == {"function": "h1", "tests": [TEST_A]}
    assert stamped["hashes"] == {"apps/m/tests/test_a.py": "t1"}


def test_a_mutant_gets_the_cpu_mutmut_would_give_it(tmp_path):
    (tmp_path / "pyproject.toml").write_text("[tool.mutmut]\ntimeout_constant = 1.0\ntimeout_multiplier = 3.0\n")

    assert mutation_recheck.budget([TEST_A, TEST_B], _stats(), root=tmp_path) == 18.0


def test_an_entry_whose_test_asserts_its_reason_is_left_to_that_test():
    """A middleware's mutant is reached by most of the suite, so re-running it costs a whole suite."""
    verified, plain, unregistered = NAME, "apps.m.x_f__mutmut__ba9876543210", "apps.m.x_g__mutmut__aaaaaaaaaaaa"
    equivalents = {verified: {"reason": "r", "verified_by": "a.py::test_b"}, plain: {"reason": "r"}}

    assert mutation_recheck.rechecked({verified, plain, unregistered}, equivalents, {}) == {plain}
