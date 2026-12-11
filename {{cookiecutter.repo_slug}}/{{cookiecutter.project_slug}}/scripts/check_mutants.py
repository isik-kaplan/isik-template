"""Fail the build unless every mutant is killed or registered; `mutmut run` exits 0 regardless.

One pass decides: a mutant the run left alive is a test to write or an entry to register. Also guards
against results that look clean but are not (stale tree, suite that failed to collect).
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

import tomllib

from scripts.mutation_cache import STATUS_BY_EXIT_CODE, verdicts
from scripts.mutation_queue import function_of, load_equivalents, load_exemptions


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_STATS = ROOT / "mutants" / "mutmut-cicd-stats.json"
DEFAULT_TREE = ROOT / "mutants"
DEFAULT_PYPROJECT = ROOT / "pyproject.toml"

# `suspicious` and `timeout` were given up on, not killed. `unending` is settled: no test can finish
# against a mutant that never ends, so none can object to it.
ALIVE = ("survived", "suspicious", "timeout", "no_tests", "segfault")
BUCKETS = ("total", "killed", "skipped", "unending", *ALIVE)


def alive_in(stats):
    return sum(stats.get(key, 0) for key in ALIVE)


def mutated_files(tree=DEFAULT_TREE):
    """Files mutmut produced results for, from the `.meta` beside each (the stats are only totals)."""
    tree = Path(tree)
    return {str(path.relative_to(tree))[: -len(".meta")] for path in tree.rglob("*.py.meta")}


def scoped_files(pyproject=DEFAULT_PYPROJECT):
    """The `only_mutate` scope, or None when nothing is scoped."""
    return tomllib.loads(Path(pyproject).read_text())["tool"]["mutmut"].get("only_mutate")


def tree_problems(tree=DEFAULT_TREE, pyproject=DEFAULT_PYPROJECT):
    """Whether the results on disk belong to this code: mutmut never adds or removes files in `mutants/`."""
    tree = Path(tree)
    if not tree.exists():
        return []

    problems = []
    mutated = mutated_files(tree)
    # Against the pyproject's checkout, not this file's.
    source_root = Path(pyproject).resolve().parent
    # Every copied file, not only ones with results: a stale migration surfaces as "failed to collect stats".
    copied = {str(path.relative_to(tree)) for path in tree.rglob("*.py")}
    gone = sorted(path for path in mutated | copied if not (source_root / path).exists())
    if gone:
        problems.append(
            "the mutants/ tree holds file(s) that no longer exist: "
            + ", ".join(gone)
            + " - it was built against an older layout. `rm -rf mutants` and run again."
        )

    scope = scoped_files(pyproject)
    if scope is None:
        return problems

    untested = sorted(set(scope) - mutated)
    if untested:
        problems.append(
            "the scope claims file(s) mutmut produced no results for: "
            + ", ".join(untested)
            + " - mutmut does not add mutants to an existing tree, so these were never mutated."
            " `rm -rf mutants` and run again."
        )
    foreign = sorted(mutated - set(scope))
    if foreign:
        problems.append(
            "results are present for file(s) outside the scope: "
            + ", ".join(foreign)
            + " - so the numbers are from a different configuration. `rm -rf mutants` and run again."
        )
    return problems


def verdicts_in(stats):
    """How many of a run's mutants were answered about."""
    settled = ("killed", "skipped", "unending", "caught_by_type_check")
    return sum(stats.get(key, 0) for key in settled) + alive_in(stats)


def unrun(stats):
    """Mutants but no verdicts: "nothing ran" otherwise looks exactly like "nothing survived"."""
    return bool(stats.get("total", 0)) and not verdicts_in(stats)


def unfinished(stats):
    """How many mutants a run produced and never answered about; `unrun` only catches all of them."""
    total = stats.get("total", 0)
    missing = total - verdicts_in(stats)
    return missing if total and missing > 0 else 0


def unanswered(tree, equivalents, exemptions):
    """Mutants the tree holds no verdict for, less the registry's, which the run skips by design."""
    names = {name for name, code in verdicts(tree).items() if code is None}
    return sorted(names - exempt(equivalents, exemptions, names))


def alive(tree):
    """The mutants the run left alive, by name, read from the tree's own sidecars."""
    statuses = {status.replace(" ", "_") for status in ALIVE}
    return sorted(
        name
        for name, code in verdicts(tree).items()
        if code is not None and STATUS_BY_EXIT_CODE.get(code, "suspicious").replace(" ", "_") in statuses
    )


def killed_by_one_test(path):
    """One test killing everything means a tree that fails on import, not a suite."""
    path = Path(path)
    if not path.exists():
        return None
    killers = Counter()
    for line in path.read_text().splitlines():
        killer = json.loads(line).get("killer") if line.strip() else None
        if killer:
            killers[killer] += 1
    total = sum(killers.values())
    if len(killers) != 1 or total < 2:
        return None
    return (
        f"all {total:,} kills came from one test, so this is a tree that fails whatever it is asked, "
        f"not a suite: {next(iter(killers))}"
    )


def cost_of(stats_path, names):
    """Seconds and suite share each survivor costs: a survivor runs its whole traced test set."""
    path = Path(stats_path)
    if not path.exists():
        return {}
    data = json.loads(path.read_text())
    tests, durations = data["tests_by_mangled_function_name"], data["duration_by_test"]
    suite = sum(durations.values()) or 1.0
    priced = {}
    for name in names:
        function = function_of(name)
        seconds = sum(durations.get(test, 0.0) for test in tests.get(function, ()))
        priced[name] = (seconds, seconds / suite * 100)
    return priced


def exempt(equivalents, exemptions, names):
    """Which of `names` either registry records as unkillable."""
    single, whole = set(load_equivalents(Path(equivalents))), set(load_exemptions(Path(exemptions)))
    return {name for name in names if name in single or function_of(name) in whole}


def read(path):
    try:
        return json.loads(Path(path).read_text())
    except (OSError, json.JSONDecodeError) as error:
        return {"unreadable": str(error)}


def table(rows):
    columns = ["run", *BUCKETS]
    widths = {name: len(name) for name in columns}
    for label, stats in rows:
        widths["run"] = max(widths["run"], len(label))
        for name in BUCKETS:
            widths[name] = max(widths[name], len(f"{stats.get(name, 0):,}"))

    header = "  ".join(name.rjust(widths[name]) for name in columns)
    lines = [header.replace("run".rjust(widths["run"]), "run".ljust(widths["run"]), 1)]
    lines.append("-" * len(lines[0]))
    for label, stats in rows:
        cells = [label.ljust(widths["run"])]
        cells += [f"{stats.get(name, 0):,}".rjust(widths[name]) for name in BUCKETS]
        lines.append("  ".join(cells))
    if len(rows) > 1:
        totals = {name: sum(stats.get(name, 0) for _, stats in rows) for name in BUCKETS}
        lines.append("-" * len(lines[0]))
        cells = ["TOTAL".ljust(widths["run"])]
        cells += [f"{totals[name]:,}".rjust(widths[name]) for name in BUCKETS]
        lines.append("  ".join(cells))
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paths", nargs="*", help="stats files, or directories to search for them")
    parser.add_argument("--label", help="name for a single file's row")
    parser.add_argument("--summary", help="also append the table here (GITHUB_STEP_SUMMARY)")
    parser.add_argument("--tree", default=DEFAULT_TREE, help="the tree the results must belong to")
    parser.add_argument("--stats", default="mutants/mutmut-stats.json", help="the map, for pricing what survived")
    parser.add_argument(
        "--kills", default="mutants/mutmut-mutants.jsonl", help="the per-mutant log, for judging what did the killing"
    )
    parser.add_argument(
        "--equivalents",
        default=str(ROOT / "mutation-equivalents.toml"),
        help="single mutants the run skips, which have no verdict by design",
    )
    parser.add_argument(
        "--exemptions",
        default=str(ROOT / "mutation-exemptions.toml"),
        help="whole functions the run skips, for the same reason",
    )
    options = parser.parse_args(argv)

    found = [(options.label or Path(path).stem, path) for path in (options.paths or [DEFAULT_STATS])]

    rows, problems = [], tree_problems(options.tree)
    for label, path in found:
        if not Path(path).exists():
            problems.append(f"{path} not found - did `mutmut run` and `mutmut export-cicd-stats` run?")
            continue
        stats = read(path)
        if "unreadable" in stats:
            problems.append(f"{path} could not be read: {stats['unreadable']}")
            continue
        rows.append((label, stats))

    one_test = killed_by_one_test(options.kills)
    if one_test:
        problems.append(one_test)

    # With the tree on disk the missing are named from it, less the registry's, which no totals can tell apart.
    names_them_itself = len(rows) == 1 and Path(options.tree).exists()
    for label, stats in rows:
        if stats.get("check_was_interrupted_by_user"):
            problems.append(f"{label}: the run was interrupted, so the results are incomplete")
        if unrun(stats):
            problems.append(
                f"{label}: none of the {stats['total']:,} mutants have a verdict - nothing was tested."
                " Check that the suite collects inside mutants/ before trusting these numbers."
            )
        elif (short := unfinished(stats)) and not names_them_itself:
            problems.append(
                f"{label}: checked {verdicts_in(stats):,} of {stats['total']:,} mutants - "
                f"{short:,} were never answered about, so this run's silence is not a pass."
            )

    if names_them_itself and not unrun(rows[0][1]):
        missing = unanswered(options.tree, options.equivalents, options.exemptions)
        if missing:
            problems.append(
                f"{len(missing):,} mutant(s) were never answered about, so this run's silence is not a pass: "
                + ", ".join(missing[:20])
            )

    rendered = table(rows) if rows else "(no results)"
    print(rendered)
    if options.summary:
        with open(options.summary, "a", encoding="utf-8") as handle:
            handle.write(f"\n## Mutation\n\n```\n{rendered}\n```\n")

    if problems:
        print("\n" + "\n".join(problems))
        return 1

    total_alive = sum(alive_in(stats) for _, stats in rows)
    if not total_alive:
        print("\nno surviving mutants")
        return 0
    survivors = alive(options.tree) if names_them_itself else []
    print(f"\n{total_alive:,} mutant(s) survived the suite:")
    priced = cost_of(options.stats, survivors)
    for name in sorted(survivors, key=lambda n: -priced.get(n, (0, 0))[0]):
        seconds, share = priced.get(name, (0.0, 0.0))
        print(f"  {seconds / 60:5.1f}m of the suite ({share:4.1f}%)  {name}" if seconds else f"  {name}")
    billed = sum(seconds for seconds, _ in priced.values())
    if billed:
        print(f"\n  these survivors are what the run spent {billed / 60:.0f} traced minutes on")
    print(
        "\nEither add a test that kills it, or record it in mutation-equivalents.toml with a reason"
        " for why no test can. Code that runs once, at import or startup, is killed by a test that calls it."
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
