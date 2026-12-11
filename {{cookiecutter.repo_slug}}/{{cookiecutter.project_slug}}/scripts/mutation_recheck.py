"""Whether the registries' reasons still hold, without paying for the ones nothing has touched.

An exempt mutant survives by definition, so re-running one never exits early and costs its whole traced
test set. "Survived" means no test in that set, at those contents, killed it - so the answer stands until
the mutated function changes, the set gains a test, or one of its tests changes. This records that per
entry beside the tree, and runs only what moved.

    python -m scripts.mutation_recheck --plan   # what a run would do, and what it would skip
    python -m scripts.mutation_recheck --run    # do it, and record what it proved
"""

import json
import os
import resource
import signal
import subprocess
import sys
from pathlib import Path

import tomllib

from scripts.mutation_cache import ROOT, STATS, TREE, WATCHED, _hashes, stale_tests, verdicts
from scripts.mutation_queue import function_of, load_equivalents, load_exemptions, skipped


LEDGER = TREE / ".recheck.json"
# Bumped when a record changes shape or meaning: an old one read under new rules reads as nothing changed.
LEDGER_VERSION = 1

SURVIVED, KILLED, INCONCLUSIVE, TIMED_OUT = "survived", "killed", "inconclusive", "timed out"
EXHAUSTED = "exhausted its cpu budget"
# pytest exits 0 for a pass and 1 for a failed test; anything else is the run going wrong. SIGXCPU is the
# mutant burning its whole budget, which a clock cannot tell apart from a busy machine.
EXIT_STATUS = {0: SURVIVED, 1: KILLED, -signal.SIGXCPU: EXHAUSTED}
# Between the soft CPU limit and the hard one, so SIGXCPU lands before SIGKILL.
CPU_GRACE = 10


def rechecked(in_tree, equivalents, exemptions):
    """The registered mutants this tree holds, less those with `verified_by`: their test asserts the reason on
    every push, and a middleware's traced set is most of the suite, so re-running them costs a whole suite each."""
    verified = {name for name, entry in equivalents.items() if entry.get("verified_by")}
    return skipped(in_tree, equivalents, exemptions) - verified


def read_ledger(path=LEDGER):
    """What the last complete pass proved, or None when there is nothing this can read."""
    path = Path(path)
    if not path.exists():
        return None
    stored = json.loads(path.read_text())
    return stored if stored.get("version") == LEDGER_VERSION else None


def plan(entries, stats, current, stored):
    """`(work, trusted)`: the tests each entry must run against, and the entries nothing reaches.

    An entry with no record has never been proven here, so it pays its whole traced set.
    """
    traced_by = stats.get("tests_by_mangled_function_name", {})
    hashes_by = stats.get("function_hashes", {})
    known = stored.get("entries", {}) if stored else {}
    baseline = stored.get("hashes") if stored else None
    if baseline is None:
        stale = None
    else:
        changed = {key for key in set(current) | set(baseline) if baseline.get(key) != current.get(key)}
        stale = stale_tests(changed, stats)

    work, trusted = {}, set()
    for name in sorted(entries):
        traced = sorted(traced_by.get(function_of(name), ()))
        before = known.get(name)
        if before is None or before.get("function") != hashes_by.get(function_of(name)):
            delta = traced
        else:
            gained = set(traced) - set(before.get("tests", ()))
            delta = sorted(gained | (set(traced) if stale is None else set(traced) & stale))
        # No tests would hand pytest no arguments, and it would run the whole suite as this mutant's answer.
        if delta:
            work[name] = delta
        elif before is None:
            trusted.add(name)
    return work, trusted


def budget(tests, stats, root=ROOT):
    """The CPU seconds one mutant may burn, as mutmut computes its own: a registry entry can be an endless loop."""
    config = tomllib.loads((Path(root) / "pyproject.toml").read_text())["tool"]["mutmut"]
    estimated = sum(stats.get("duration_by_test", {}).get(test, 0.0) for test in tests)
    return (estimated + config.get("timeout_constant", 1.0)) * config.get("timeout_multiplier", 15.0)


def _cap_cpu(seconds):
    resource.setrlimit(resource.RLIMIT_CPU, (seconds, seconds + CPU_GRACE))


def run_one(name, tests, seconds, tree=TREE):
    """One mutant against these tests, stopping at the first that objects. CPU is the mutant's own budget;
    the wall limit only says the machine was too busy to find out."""
    cpu = int(seconds) + 1
    try:
        result = subprocess.run(
            [sys.executable, "-m", "pytest", *tests, "-q", "-x", "-n0", "--no-cov", "--tb=no", "-p", "no:randomly"],
            cwd=str(tree),
            env={**os.environ, "MUTANT_UNDER_TEST": name},
            capture_output=True,
            text=True,
            timeout=seconds * 2,
            preexec_fn=lambda: _cap_cpu(cpu),
        )
    except subprocess.TimeoutExpired:
        return TIMED_OUT
    return EXIT_STATUS.get(result.returncode, INCONCLUSIVE)


def recheck(entries, stats, current, stored):
    """Every entry's standing: survived, killed, inconclusive, timed out, exhausted, trusted or unchanged."""
    work, trusted = plan(entries, stats, current, stored)
    standing = {name: "trusted" for name in trusted}
    for name in sorted(entries):
        if name not in work and name not in trusted:
            standing[name] = "unchanged"
    for name, tests in sorted(work.items()):
        standing[name] = run_one(name, tests, budget(tests, stats))
    return standing


def stamp(entries, stats, current, standing):
    """The ledger a complete pass leaves. A killed, inconclusive or timed-out entry is left out, so the next
    pass runs it again; one that exhausted its CPU is kept, as re-running buys the same answer."""
    traced_by = stats.get("tests_by_mangled_function_name", {})
    hashes_by = stats.get("function_hashes", {})
    kept = {}
    for name in sorted(entries):
        if standing.get(name) not in (KILLED, INCONCLUSIVE, TIMED_OUT):
            function = function_of(name)
            kept[name] = {"function": hashes_by.get(function), "tests": sorted(traced_by.get(function, ()))}
    return {"version": LEDGER_VERSION, "hashes": current, "entries": kept}


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) != 1 or argv[0] not in ("--plan", "--run"):
        print(__doc__)
        return 2
    if not STATS.exists():
        print("no map in the tree, so there is nothing to re-check against")
        return 2

    stats = json.loads(STATS.read_text())
    entries = rechecked(set(verdicts(TREE)), load_equivalents(), load_exemptions())
    current = _hashes(ROOT, WATCHED)
    stored = read_ledger(LEDGER)

    if argv[0] == "--plan":
        work, trusted = plan(entries, stats, current, stored)
        for name, tests in sorted(work.items()):
            print(f"{len(tests):5d}  {name}")
        print(f"{len(work)} to run, {len(trusted)} on trust, {len(entries) - len(work) - len(trusted)} unchanged")
        return 0

    standing = recheck(entries, stats, current, stored)
    LEDGER.write_text(json.dumps(stamp(entries, stats, current, standing), indent=2, sort_keys=True))
    print(
        json.dumps(
            {
                "checked": sum(1 for value in standing.values() if value not in ("trusted", "unchanged")),
                "trusted": sum(1 for value in standing.values() if value == "trusted"),
                "unchanged": sum(1 for value in standing.values() if value == "unchanged"),
                **{
                    key: sorted(name for name, value in standing.items() if value == status)
                    for key, status in (
                        ("killed", KILLED),
                        ("inconclusive", INCONCLUSIVE),
                        ("timed_out", TIMED_OUT),
                        ("exhausted", EXHAUSTED),
                    )
                },
            }
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
