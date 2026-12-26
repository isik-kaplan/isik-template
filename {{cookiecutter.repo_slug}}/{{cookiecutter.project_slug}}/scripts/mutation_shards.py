"""Which source files each mutation shard owns, and how a shard is selected.

The mutants are sharded, not the tests: a mutant is killed if any test kills it, so every shard runs the
whole suite and differs only in what it mutates. `only_mutate` sits outside mutmut's config fingerprint,
so varying it per shard costs no cached verdicts.

    rm -rf mutants                                  # required when switching, see below
    python -m scripts.mutation_shards users_api
    python -m scripts.mutation_shards --json        # the shards this project has, for CI's matrix
    python -m scripts.mutation_shards --clear       # mutate everything again

mutmut builds that tree once and never adds scaffolding for a newly included file, so without the
removal a run walks the previous shard's mutants and reports their verdicts.
"""

import ast
import json
import sys
from fnmatch import fnmatch
from pathlib import Path

import tomllib


ROOT = Path(__file__).resolve().parent.parent
PYPROJECT = ROOT / "pyproject.toml"

BEGIN = "# --- only_mutate: written by scripts/mutation_shards.py, do not edit by hand ---"
END = "# --- end only_mutate ---"

# shard -> patterns, tried in order: a file belongs to the first shard with a pattern that matches it, and
# the last shard takes whatever is left, so every file that produces mutants is in exactly one. Patterns
# rather than files, so a feature the bake left out simply leaves its shard empty.
SHARDS = {
    "users_api": ["apps/users/api/*"],
    "users_proof": ["apps/users/reauthentication/*", "apps/users/second_factor*", "apps/users/token_pause.py"],
    "users_accounts": [
        "apps/users/adapters/*",
        "apps/users/social_login.py",
        "apps/users/tasks/*",
        "apps/users/backends/*",
        "apps/users/models/*",
        "apps/users/management/*",
    ],
    # How somebody gets in: signing up, signing in, and what is asked on the way.
    "users_sign_in": [
        "apps/users/age*",
        "apps/users/app_sessions.py",
        "apps/users/apple_in_browser/*",
        "apps/users/authentication.py",
        "apps/users/headless*",
        "apps/users/login_policy.py",
        "apps/users/passkeys.py",
        "apps/users/phone_*",
        "apps/users/session_lifetime.py",
        "apps/users/sign*",
    ],
    "users": ["apps/users/*"],
    "oauth_api": ["apps/oauth_provider/api/*"],
    "oauth_provider": ["apps/oauth_provider/*"],
    "common_logging": ["apps/common/logging/*", "apps/common/management/*"],
    "common": ["apps/common/*"],
    "documents": ["apps/documents/*", "apps/attachments/*", "apps/references/*"],
    "notifications": ["apps/features/*", "apps/notifications/*"],
    "rest": ["*"],
}


def _mutmut_config():
    return tomllib.loads(PYPROJECT.read_text())["tool"]["mutmut"]


def _defines_a_function(path):
    """mutmut wraps functions, so a module without one produces no mutants however long it is."""
    return any(
        isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) for node in ast.walk(ast.parse(path.read_text()))
    )


def files_that_produce_mutants():
    config = _mutmut_config()
    for root in config["source_paths"]:
        for path in sorted((ROOT / root).rglob("*.py")):
            relative = path.relative_to(ROOT).as_posix()
            if any(fnmatch(relative, pattern) for pattern in config["do_not_mutate"]):
                continue
            if _defines_a_function(path):
                yield relative


def owner(path):
    return next(name for name, patterns in SHARDS.items() if any(fnmatch(path, pattern) for pattern in patterns))


def owned():
    """shard -> the files it mutates in this project, leaving out the shards it has nothing for."""
    files = {}
    for path in files_that_produce_mutants():
        files.setdefault(owner(path), []).append(path)
    return {name: files[name] for name in SHARDS if name in files}


def _without_the_block(text):
    if BEGIN not in text:
        return text
    before, rest = text.split(BEGIN, 1)
    _, after = rest.split(END, 1)
    return before + after.removeprefix("\n")


def write_shard(name):
    text = _without_the_block(PYPROJECT.read_text())
    if name is not None:
        entries = "\n".join(f'    "{path}",' for path in owned()[name])
        block = f"{BEGIN}\n# shard: {name}\nonly_mutate = [\n{entries}\n]\n{END}\n"
        text = text.replace("[tool.mutmut]\n", f"[tool.mutmut]\n{block}", 1)
    PYPROJECT.write_text(text)


def main(argv):
    if len(argv) != 1:
        print(__doc__)
        return 2
    argument = argv[0]
    # CI builds its job matrix from this rather than repeating the names, so a shard added here is run.
    if argument == "--json":
        print(json.dumps(list(owned())))
        return 0
    if argument == "--clear":
        write_shard(None)
        print("only_mutate cleared - the next run mutates everything. rm -rf mutants first.")
        return 0
    shards = owned()
    if argument not in shards:
        print(f"no shard {argument!r} in this project. one of: {', '.join(shards)}")
        return 2
    write_shard(argument)
    print(f"scoped to {argument} ({len(shards[argument])} files). rm -rf mutants before running.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
