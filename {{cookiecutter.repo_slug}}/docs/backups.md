# Backups

pgBackRest backs the database up into this host's `backups` volume, and into a remote too when
`{{ cookiecutter.config_prefix }}__BACKUP__REMOTE__TYPE` names one: s3 (any S3-compatible), sftp, gcs or azure, encrypted
with `{{ cookiecutter.config_prefix }}__BACKUP__REMOTE__PASSPHRASE`. The `backup` container takes a full backup weekly and a
differential daily, and Postgres ships every change as it writes it (at least every
`{{ cookiecutter.config_prefix }}__BACKUP__ARCHIVE_INTERVAL`, 60s by default), so any moment in the last
`{{ cookiecutter.config_prefix }}__BACKUP__RETENTION_DAYS` (14) can be restored. They're on wherever `DEBUG` is off;
`{{ cookiecutter.config_prefix }}__BACKUP__ENABLED` says otherwise. `backup`'s healthcheck fails when Postgres can't ship
its changes or a repo has no backup from the last 26 hours.

- `bin/{{ cookiecutter.repo_slug }} backup list`: what each repo holds, and the earliest moment it can restore.
- `bin/{{ cookiecutter.repo_slug }} backup now [--full]`: one now, before a risky migration say.
- `bin/{{ cookiecutter.repo_slug }} restore [--to TIME] [--from remote]`: stops whatever writes to the database, restores
  the latest state (or TIME's, e.g. `"2026-12-20 14:05:00+00"`) from this host (or the remote), and starts it all
  again. The remote is the one to use when this host is gone: on a new host, the same `.env` reaches it.

## Extending it

The remote takes any pgBackRest `repo2-*` option. `docker-compose.yml` names the ones passed on, under
`x-backup-environment`; add a line for one it doesn't name:

```yaml
  BACKUP_REMOTE_OPTION_S3_KEY_TYPE: "auto"
```

## Watch out for

- Backups hold the database alone. Uploads are backed up apart: see [storage](storage.md).
- Keep the passphrase somewhere besides this host. The remote copy can't be read without it.
- A restore replaces the database and stops the app meanwhile. Try one before you need it.
