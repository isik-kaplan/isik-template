#!/usr/bin/env python3
"""
The database's backups, by pgBackRest: repo 1 on this host's `backups` volume, always; repo 2 a remote, when
BACKUP_REMOTE_TYPE names one. Postgres ships its WAL to both as it writes it, so any moment inside the retention can
be restored.

  backup pgbackrest <args>             pgBackRest, configured from the environment (pgbackrest-env <args> is the
                                       same, for Postgres's archive_command and recovery's restore_command)
  backup schedule                      the `backup` container: a full backup weekly, a differential daily, per repo
  backup health                        the `backup` container's healthcheck
  backup now [--full]                  a backup into every repo, now: differential, or full when asked or the first
  backup list                          what each repo holds
  backup restore [--to TIME] [--from local|remote]
                                       into the stopped database's data directory: the latest state, or TIME's
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time


STANZA = "main"
LOCAL, REMOTE = 1, 2
FULL_EVERY = 7 * 24 * 3600
ANY_EVERY = 24 * 3600
# A day's backup, plus room for one slow run, before the healthcheck calls it missed.
STALE_AFTER = 26 * 3600
SOCKET = "/var/run/postgresql"


def enabled():
    """BACKUP_ENABLED when set; otherwise on wherever DEBUG is off, so a deployment is backed up from its first boot."""
    explicit = os.environ.get("BACKUP_ENABLED", "").strip().lower()
    if explicit:
        return explicit == "true"
    return os.environ.get("DEBUG", "").strip().lower() != "true"


def remote():
    return bool(os.environ.get("BACKUP_REMOTE_TYPE"))


def repos():
    return [LOCAL, REMOTE] if remote() else [LOCAL]


def _secret_file(name, content):
    """pgBackRest reads SFTP and GCS keys from files; the environment holds their contents, with \\n for line breaks."""
    path = os.path.join(tempfile.gettempdir(), f"backup-{name}")
    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
        file.write(content.replace("\\n", "\n"))
    return path


def environment():
    env = dict(os.environ)
    retention = env.get("BACKUP_RETENTION_DAYS") or "14"
    env.update(
        PGBACKREST_STANZA=STANZA,
        PGBACKREST_PG1_PATH=env["PGDATA"],
        PGBACKREST_PG1_SOCKET_PATH=SOCKET,
        PGBACKREST_COMPRESS_TYPE="zst",
        PGBACKREST_LOG_LEVEL_FILE="off",
        PGBACKREST_REPO1_PATH="/var/lib/pgbackrest",
        PGBACKREST_REPO1_RETENTION_FULL_TYPE="time",
        PGBACKREST_REPO1_RETENTION_FULL=retention,
    )
    # Postgres's entrypoint keeps POSTGRES_* from the server, so archive_command has none; it doesn't connect anyway.
    if "POSTGRES_USER" in env:
        env.update(PGBACKREST_PG1_USER=env["POSTGRES_USER"], PGBACKREST_PG1_DATABASE=env["POSTGRES_DB"])
    if remote():
        env.update(
            PGBACKREST_REPO2_TYPE=env["BACKUP_REMOTE_TYPE"],
            PGBACKREST_REPO2_PATH=env.get("BACKUP_REMOTE_PATH") or "/backups",
            PGBACKREST_REPO2_CIPHER_TYPE="aes-256-cbc",
            PGBACKREST_REPO2_CIPHER_PASS=env["BACKUP_REMOTE_PASSPHRASE"],
            PGBACKREST_REPO2_RETENTION_FULL_TYPE="time",
            PGBACKREST_REPO2_RETENTION_FULL=retention,
        )
        # Every BACKUP_REMOTE_OPTION_X is pgBackRest's repo2-x: its option reference has each remote kind's settings.
        for key, value in os.environ.items():
            if key.startswith("BACKUP_REMOTE_OPTION_") and value:
                env[f"PGBACKREST_REPO2_{key.removeprefix('BACKUP_REMOTE_OPTION_')}"] = value
        if env.get("BACKUP_REMOTE_SFTP_PRIVATE_KEY"):
            env["PGBACKREST_REPO2_SFTP_PRIVATE_KEY_FILE"] = _secret_file("sftp", env["BACKUP_REMOTE_SFTP_PRIVATE_KEY"])
        if env.get("BACKUP_REMOTE_GCS_KEY"):
            env["PGBACKREST_REPO2_GCS_KEY"] = _secret_file("gcs", env["BACKUP_REMOTE_GCS_KEY"])
    return env


def pgbackrest(*args, check=True, capture=False):
    return subprocess.run(["pgbackrest", *args], env=environment(), check=check, text=True, capture_output=capture)


def info():
    result = pgbackrest("info", "--output=json", capture=True)
    stanzas = json.loads(result.stdout)
    return stanzas[0] if stanzas else {}


def age(backups, repo, types):
    """Seconds since the repo's newest backup of these types finished; None when it has none."""
    stops = [
        backup["timestamp"]["stop"]
        for backup in backups
        if backup["database"]["repo-key"] == repo and backup["type"] in types
    ]
    return time.time() - max(stops) if stops else None


def psql(sql):
    result = subprocess.run(
        ["psql", "-h", SOCKET, "-U", os.environ["POSTGRES_USER"], "-d", os.environ["POSTGRES_DB"], "-Atqc", sql],
        check=True,
        text=True,
        capture_output=True,
    )
    return result.stdout.strip()


def command_pgbackrest(args):
    if "archive-push" in args and not enabled():
        # Off: Postgres may recycle the segment, as with archiving off.
        return 0
    return pgbackrest(*args, check=False).returncode


def command_schedule(args):
    if not enabled():
        print("Backups are off (BACKUP__ENABLED, or DEBUG on); nothing to schedule.", flush=True)
        while True:
            time.sleep(3600)
    while subprocess.run(["pg_isready", "-q", "-h", SOCKET], check=False).returncode != 0:
        time.sleep(2)
    pgbackrest("stanza-create")
    while True:
        backups = info().get("backup", [])
        for repo in repos():
            full = age(backups, repo, {"full"})
            latest = age(backups, repo, {"full", "diff", "incr"})
            kind = "full" if full is None or full > FULL_EVERY else "diff" if latest > ANY_EVERY else None
            if kind:
                print(f"Taking a {kind} backup into repo {repo}.", flush=True)
                # A failed run is the healthcheck's to report; the next hour tries again.
                pgbackrest("backup", f"--repo={repo}", f"--type={kind}", check=False)
        time.sleep(3600)


def command_health(args):
    if not enabled():
        return 0
    failing = psql(
        "select coalesce(last_failed_time > coalesce(last_archived_time, 'epoch'), false) from pg_stat_archiver"
    )
    if failing == "t":
        print("Postgres is failing to archive its WAL: see the database's log.")
        return 1
    backups = info().get("backup", [])
    for repo in repos():
        latest = age(backups, repo, {"full", "diff", "incr"})
        if latest is None or latest > STALE_AFTER:
            print(f"Repo {repo} has no backup from the last {STALE_AFTER // 3600} hours.")
            return 1
    return 0


def command_now(args):
    backups = info().get("backup", [])
    for repo in repos():
        kind = "full" if args.full or age(backups, repo, {"full"}) is None else "diff"
        print(f"Taking a {kind} backup into repo {repo}.", flush=True)
        pgbackrest("backup", f"--repo={repo}", f"--type={kind}")
    return 0


def command_list(args):
    return pgbackrest("info", check=False).returncode


def command_restore(args):
    repo = REMOTE if args.source == "remote" else LOCAL
    if repo == REMOTE and not remote():
        print("No remote is configured: BACKUP__REMOTE__TYPE is unset.", file=sys.stderr)
        return 1
    if os.path.exists(os.path.join(os.environ["PGDATA"], "postmaster.pid")):
        print("Stop the database first: a restore rewrites its data directory.", file=sys.stderr)
        return 1
    target = ["--type=time", f"--target={args.to}", "--target-action=promote"] if args.to else []
    # --cmd: recovery's restore_command fetches the WAL through the same wrapper, so it finds the repos too.
    command = ["restore", "--delta", f"--repo={repo}", "--cmd=/usr/local/bin/pgbackrest-env", *target]
    return pgbackrest(*command, check=False).returncode


def main(argv):
    if argv[:1] == ["pgbackrest"]:
        # By hand, not argparse: pgBackRest's own options would read as this script's.
        return command_pgbackrest(argv[1:])
    parser = argparse.ArgumentParser(prog="backup", description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(required=True)
    commands.add_parser("schedule").set_defaults(run=command_schedule)
    commands.add_parser("health").set_defaults(run=command_health)
    now = commands.add_parser("now")
    now.add_argument("--full", action="store_true")
    now.set_defaults(run=command_now)
    commands.add_parser("list").set_defaults(run=command_list)
    restore = commands.add_parser("restore")
    restore.add_argument("--to", help='a time, e.g. "2026-12-20 14:05:00+00"; the latest state when left out')
    restore.add_argument("--from", dest="source", choices=["local", "remote"], default="local")
    restore.set_defaults(run=command_restore)
    args = parser.parse_args(argv)
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
