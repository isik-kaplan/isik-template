"""Turn a survivor list into work: registries subtracted, grouped by file, worst first.

python -m mutmut results > results.txt
python -m scripts.toolbox.triage results.txt --diffs
"""

import argparse
import sys
from pathlib import Path

from scripts.toolbox.generated import diff_of, is_registered, registered, source_of


# What `mutmut results` calls a mutant the run left alive; a bare name counts as one too.
ALIVE = {"survived", "suspicious", "timeout", "no tests", "segfault"}


def survivors_in(path):
    names = set()
    for line in Path(path).read_text().splitlines():
        name, _, status = line.strip().rpartition(": ")
        if not name:
            name, status = line.strip(), "survived"
        if name and status in ALIVE:
            names.add(name)
    return sorted(names)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("report", help="`mutmut results` output, or one mutant name per line")
    parser.add_argument("--diffs", action="store_true", help="print what each mutant changes")
    options = parser.parse_args(argv)

    single, whole = registered()
    by_file, orphans, exempt = {}, [], 0
    for name in survivors_in(options.report):
        if is_registered(name, single, whole):
            exempt += 1
            continue
        source = source_of(name)
        (by_file.setdefault(source, []) if source else orphans).append(name)

    total = sum(len(names) for names in by_file.values())
    print(f"{total} to decide, {exempt} already registered, across {len(by_file)} files\n")
    for source, names in sorted(by_file.items(), key=lambda item: (-len(item[1]), item[0])):
        print(f"{len(names):4}  {source}")
        if not options.diffs:
            continue
        for name in names:
            print(f"        {name.rpartition('.')[2]}")
            diff = diff_of(name)
            if diff is None:
                print("          !! not generated any more - the source changed since this report")
            for line in diff or []:
                print(f"          {line.rstrip()[:130]}")
    if orphans:
        print(f"\n{len(orphans)} names resolved to no file:")
        for name in orphans:
            print(f"    {name}")
    return 1 if total or orphans else 0


if __name__ == "__main__":
    sys.exit(main())
