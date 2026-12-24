# Taking a newer template release

This project came from [isik-template](https://github.com/isik-kaplan/isik-template). `.template-version` says which
release. A later one is taken as one commit: what the template itself changed between the two releases, for the answers
this project was generated with, merged by git into the code as it is.

## Before

1. Read the template's [CHANGELOG](https://github.com/isik-kaplan/isik-template/blob/master/CHANGELOG.md), every release
   after yours up to the one you want. The **Upgrading** notes say what each asks of a project.
2. Start from a clean tree, on a branch of its own.

`.template-answers.json` holds this project's answers. A new release may ask new questions, which get their defaults; add
one to the file first to answer it yourself.

## Take it

```
python3 scripts/template_upgrade.py 0.2.0
git diff --stat refs/template/0.1.0 refs/template/0.2.0
git cherry-pick --no-commit refs/template/0.2.0
```

That is from 0.1.0 to 0.2.0; the first command prints the other two for the releases at hand. It generates the project
twice in a temporary directory, with your release and the new one, and brings the difference here as
`refs/template/<release>`. It changes nothing else. The second shows what the template changed. The
third merges it. To back out before committing, `git reset --hard`.

Settle the conflicts: `git status` lists them. "Deleted by us" is a file you removed and the template changed; keep it out
with `git rm`.

## After

1. The lock files are this project's own: `uv lock` in `{{ cookiecutter.project_slug }}/`, and `npm install` in
   `{{ cookiecutter.project_slug }}-frontend/`.
2. `docker compose build`, then `docker compose run --rm backend python manage.py makemigrations --check`.
   "Conflicting migrations" means you and the template each added one to the same app: `makemigrations --merge` joins
   them. Anything else it names is where you changed a model of the template's: run `makemigrations`.
3. `bin/{{ cookiecutter.repo_slug }} up`, then `bin/{{ cookiecutter.repo_slug }} migrate`.
4. `python3 scripts/settings_doc.py write`, `scripts/pre-commit/openapi_check.sh --write`, and `npm run lint` in
   `{{ cookiecutter.project_slug }}-frontend/`.
5. Run [the tests](development.md#testing) and commit. `.template-version` is part of the change, so it names the new
   release.

## What usually conflicts

- `README.md`, and this folder: keep your words and take the facts.
- Files where every feature has a line: `apps/notifications/kinds.py`, `apps/users/permissions.py`, `settings.py`,
  `apps/features/declarations.py`. Both sides added lines at one place; keep both.
- The translation catalogs. A project generated without a feature has none of its strings, and a release may bring some
  back beside others that changed. Take them, then run `npx i18next-cli extract` in the web{% if cookiecutter.include_mobile %} and the mobile{% endif %} app: it drops what
  nothing uses.
- `packages/api/src/schema.ts` and `docs/settings.md` are generated. Take either side; step 4 writes them again.

## A project from 0.1.0

0.1.0 brought neither the script nor the answers. Copy `scripts/template_upgrade.py` from the template's repository, and
give it the answers cookiecutter kept on the machine that generated the project:

```
python3 scripts/template_upgrade.py 0.2.0 --answers ~/.cookiecutter_replay/isik-template.json
```

Check that the file is this project's: cookiecutter keeps only the last one generated. If it isn't, write
`.template-answers.json` by hand, a JSON object with an entry for each question in the template's `cookiecutter.json` you
answered. The merge brings the script and the file.
