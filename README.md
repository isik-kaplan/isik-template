# isik-template

A cookiecutter template for single-tenant Django + Next.js applications, built on the
[isik](https://github.com/isik-kaplan/isik) Python package and
[@isikk/core](https://github.com/isik-kaplan/isik-ts) TypeScript package, following conventions
established across several prior Django + Next.js projects built the same way.

Releases are versioned: [CHANGELOG.md](CHANGELOG.md) says what each brings and what it asks of a project taking it, and a
generated project's `.template-version` names the one it came from. To release, move Unreleased's notes under the new
version and set it in `pyproject.toml` and `cookiecutter.json` (`_template_version`); `tests/test_versioning.py` fails
while the three disagree. The commit is the release: there are no tags.

Stack: Django + django-hosts + django-allauth (headless) + drf-spectacular + django-pghistory/
pgtrigger + Celery/RabbitMQ and Garage (optional), Next.js + shadcn/ui (optionally an Expo/React Native app alongside it),
all wired together in Docker Compose with a Playwright e2e suite (mailpit, plus a disposable
Authentik instance for social login) covering the full auth surface end to end.

`User` is tracked with `@track_events()`, exposed at `/v0/users/{id}/history/` and
`/v0/users/history/` to the account's owner and to staff only (showing what `UserSerializer` shows;
a password change, sign-in or permission change is listed, never its values) and named by whoever
caused them - a request's session, or, via `HistoryContextTask`, a Celery task the request dispatched.

Two-factor authentication is opt-in per user via `allauth.mfa`, unless `mfa_required` says who must have it: an
authenticator app (TOTP), recovery codes, and passkeys - a passkey also signs in on its own, except where sign-in is
through providers only (`MFA_PASSKEY_LOGIN_ENABLED`). Anyone with a factor is challenged for it after their
password or social login; the profile's 2FA tab enrolls and removes factors. The e2e stack serves a
self-signed https listener beside plain http, since WebAuthn exists only in a secure context.

Every string is authored in English and everything (backend error/admin copy, web, mobile) is
translatable via `LANGUAGES`/`LocaleMiddleware`-equivalent wiring and i18next; the active language
is a signed-in `User.language` preference, falling back to the browser's own `Accept-Language` -
never a URL segment. `languages` (cookiecutter) names which languages a generated project ships;
`en` is always first and any others get real, empty catalogs scaffolded (not machine-translated) -
see the generated project's own `post_gen_project.py` printout for exactly which files to fill in.

Legal pages come as rendering without text: `/docs/legal/<slug>` serves each document a generated project's owner
writes and publishes in the admin (terms of service and privacy policy by default; the bake asks which), every footer
links them, signup records which version was accepted, and a cookie disclosure stands in for a banner, since nothing
the app stores needs consent. Generation ends with the generated `SETUP.md`'s checklist of first steps, each legal
document named with where to write it and where it is read.

Permissions are declared in code, as `where:action:what` names synced into `auth_permission` on every migrate, and
granted by the one rule that you may hand on only what you hold yourself; staff work in the admin, a part of the web
app served at `admin.<domain>`: people, groups, invitations, features, legal documents, site settings and the rest,
each to whoever may see it. The project can also be an OAuth 2.0 / OpenID Connect provider for other apps
(django-oauth-toolkit), switched by `<PREFIX>__OAUTH_PROVIDER__MODE`: `off`, `approval` (anybody signed in registers
an app and a superuser approves it), `auto` or `site` (staff choose). An approved app signs people in with their consent, and can act for
them on the API with the permissions they let it have - never more than they hold themselves.

Every generated project carries its own documentation: a README for the first hour, `SETUP.md` to launch, and `docs/`
with a page for each part the bake kept, from `docs/INDEX.md`.

## Usage

```
uvx cookiecutter gh:isik-kaplan/isik-template
```

You'll be prompted for `project_name`, `description`, `author_name`, `author_email` and `domain` -
none of these have defaults; they're the choices that actually shape the generated project. See
`cookiecutter.json` for every field.

`languages` (default `en`) is a comma-separated list of ISO codes, `en` always first - e.g.
`en,tr`. It drives the backend's `LANGUAGES`, the frontend's i18next resources, and which languages
a signed-in user can pick between; see the generated project's `docs/languages.md` for what an extra
language actually needs filled in before it ships.

`social_login` (`on`, `off` or `excluded`) is whether sign-in through providers starts on, or is left out of the code.
Which providers is not a question: a generated project offers whichever allauth providers its
`<PREFIX>__SOCIAL_LOGIN__PROVIDERS` env var names, read at startup by the backend and the web
frontend alike, so a provider is added later with an env change and a restart. Its buttons get a
real brand icon for the providers the frontend bundles one for (google, apple, github, microsoft,
facebook, slack, twitter_oauth2, linkedin_oauth2); any other stays text-only unless
`<PREFIX>__SOCIAL_LOGIN__ICONS` points at one - `provider_id=url-or-path` pairs, comma-separated.
The generated `SETUP.md` walks through it.

`include_mobile` (default `n`) adds an Expo/React Native app (`apps/mobile`) alongside the web
frontend, against the backend's existing `allauth.headless` app client (token-based, no cookies) -
login/signup/session/logout (including the second-factor step for an account with TOTP or recovery
codes), password reset, a `profile/` section (account details, emails,
password, connected accounts, active sessions), native Sign in with Google/Apple where
the build's `EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS` names them, and i18next/react-i18next wired to the device's own
locale (falling back to English), same `languages` list as the backend and web. Emailed links open in the app once its
signing identities are set (`<PREFIX>__APP_LINKS__*`), and on the website otherwise. The admin is on the web alone.

Every project runs background tasks on Celery: RabbitMQ, a worker and beat. `storage` picks where
uploads go: `garage` (default) bundles a one-node [Garage](https://garagehq.deuxfleurs.fr/) S3 for development, tests and production;
`s3` keeps that Garage for development and tests only and points production at a provider; `disk`
writes to a Docker volume through Django's `FileSystemStorage`, with no storage service at all. In
all three no stored file is public: a view decides who may have one and answers with
`apps.common.files.serve_file()`, and nginx sends the file (`X-Accel-Redirect`). `cache` picks where
rate limits keep their counts: `redis` (default) bundles a Redis; `database` keeps them in a Postgres
table, with no service of its own. Either is one store every process shares, which per-process memory
would not be. `email` picks the provider outgoing mail goes through; `smtp`, any SMTP server, is the
only one so far. No credential is asked at bake time: each provider reads its own env vars, which
`.env.example` lists for the provider chosen, and development prints mail to the log whichever it is.

`phone` puts a phone number on accounts, through allauth's own phone support: `excluded` (the default)
leaves its code out; `optional` lets a signup add one, verified by a texted code, that never signs anyone
in; `required` asks every signup for one, and the number then signs in with the password, like the
address. Either way the email address stays required, and a number is never a second factor or a way
to reset a password. `sms` picks the provider those codes go through, `twilio` the only one so far;
like `email`, it reads its credentials from env vars and prints texts to the log in development.
`phone_enabled` (`on` or `off`) is where `ACCOUNTS__PHONE__ENABLED` starts: switched off, the code stays
but nobody is asked for, shown or texted a number, and the Twilio credentials are not needed.

`name_requirement` picks what a signup asks people to be called: a full name and a handle, each
required, optional or not asked for, in the five combinations that always leave somebody a name
(`username_with_optional_full`, the default, asks for a handle and offers the name). Under every
answer the email address is the identifier, unique in the database, and always signs in; the handle
signs in too where every account must have one. The backend enforces the answer at signup and on the
profile, and its tests cover all five whichever one a project was generated with, so it needs no
context of its own in CI.

Most features take `on`, `off` or `excluded`: on and off are where an env switch starts, and `excluded` leaves the code
out - `webhooks`, `personal_access_tokens`, `impersonation`, `invitations`, `billing`, `legal_documents`, `attachments`
and more. `cookiecutter.json`'s `__prompts__` says what each answer means.

`mfa_required` is where `MFA__REQUIRED` starts: who must have an authenticator app or a passkey -
`off` (the default), `superusers`, `staff` (staff and superusers) or `everyone`. Later, the env var also
takes a dotted path to a rule of the project's own. Somebody it covers who has neither reaches nothing but
the two-factor setup until they set one up; `MFA__REQUIRED_FROM` gives people a date to do it by, with a
banner and reminders before it. Like `name_requirement`, its tests cover every preset whichever was chosen.

## Developing this template

```
uv sync
uv run pytest
```

`tests/` bakes the template with several context fixtures (`tests/contexts/*.json`) and checks the
result at increasing cost:

- `test_bake_structure.py`, `test_docker_compose.py`, `test_pre_gen_validate.py` - fast, structural
  (no Docker/npm needed).
- `test_docs.py` - as fast: every link, path and setting the generated project's pages name exists in the bake, no page
  is missing from the index or names a feature left out, and `docs/settings.md` is fresh.
- `test_e2e.py` - bakes the "minimal" context, switches social login off in its `e2e/.env`, boots the
  full compose stack (including a disposable Authentik instance) and runs the Playwright suite
  against it - the login/signup page without provider buttons is otherwise untested. Slow (minutes); skips
  only if `docker` itself isn't available.
- `test_rate_limits.py` - boots a bake's real nginx between two stand-ins that echo every request
  back, and checks who it names as the client, what it counts and how it refuses, in both
  `tls_termination` modes. Only the server image is built.
- `test_backend.py` - bakes each context but "default", builds its backend image and runs the backend
  suite (100% coverage) against a real database and, unless files go to disk, Garage. One CI job per
  context, side by side.

The answers that change what the backend runs (`storage`, `tls_termination`, `cache`) are covered
pairwise rather than in every combination: every answer meets every answer of the others somewhere. "default" plus the contexts in `test_backend.py` do that for the backend suite, with
`garage` and `s3` counted as one there, since they render the same code; `PAIRWISE` in
`tests/conftest.py` does it with all three storage answers for the cheaper bake-and-validate checks in
`test_docker_compose.py`. The smallest stack is "minimal" (`disk` storage).

Every other answer is paired by `scripts/bake_combinations.py`, which writes
[docs/bake-combinations.md](docs/bake-combinations.md): every row meeting each answer with each other, the
ones CI's `unit-suites` job bakes (`test_unit_suites.py`: backend, web and mobile unit suites at 100% each,
plus the "excluded" context), and why the rest are left out. `test_bake_combinations.py` fails while the doc
or the CI matrix falls behind the answers.

The "default" context (`include_mobile: true` and two languages - the "everything on"
configuration, with the OIDC test IdP its `e2e/.env` switches on) has its backend build/coverage, backend-mutation, frontend
build/lint/test, frontend-mutation, mobile lint/test, mobile-mutation and e2e no longer
hand-mirrored here at all: `scripts/bake_and_trigger_real_ci.py`
bakes it, force-pushes the result to a dedicated sandbox repo, and waits for *that* repo's own real
`ci.yml` to run - catching bugs in the workflow file itself (trigger conditions, job graph,
cache/action syntax) that replaying commands by hand never could. CI-only: it needs a
`BAKE_SANDBOX_TOKEN` secret (a PAT scoped to the sandbox repo - the default `GITHUB_TOKEN` is
deliberately blocked from triggering workflow runs it pushes itself), so it isn't part of
`uv run pytest`.

`hooks/_validate.py` (the bake-time validation `pre_gen_project.py` calls) has its own mutmut run
too, checked in `pre-gen-validate-mutation`, so both this repo's own tooling and the generated
project it produces carry the same 100%-mutation-clean bar - see `mutation-exemptions.toml` at the
root for this repo's own exemptions, and the generated project's `mutation-equivalents.toml`/
`mutation-exemptions.toml` for its. Run it locally with `uv run python scripts/mutmut_run.py run`
rather than bare `mutmut run`: the wrapper names each mutant after the mutation it makes, which is
what the exemption keys are.

Generated projects get their own `.github/workflows/ci.yml` covering the same tiers. Its
`backend-mutation` runs mutmut once per shard of `scripts/mutation_shards.py` (each runs the whole
suite against its own files' mutants), and `backend-mutation-union` fails unless every shard
reported. Its `frontend-mutation` runs Stryker once per shard of `apps/web/scripts/mutation-shards.mjs` (a matrix read
from that file, with an incremental cache per shard, inside the same `tester` image as `frontend`), and
`mobile-mutation` does the same over the mobile app, sharded by folder and purpose (`apps/mobile/scripts/mutation-shards.mjs`). Stryker's own `break` is off in both: the gate is
`packages/mutation-check/check-mutants.mjs`, which fails on any surviving mutant not named in that app's
`mutation-exemptions.json`, and on any entry no surviving mutant matches.

### Documenting a feature

A feature's page is `{{cookiecutter.repo_slug}}/docs/<feature>.md`: what it does for people, how it is switched, how to
extend it with one real example, what to watch out for. Add its line to `docs/INDEX.md`, under the same Jinja condition as
the feature, and, if a bake can leave the feature out, name the page in `remove_docs()` in `hooks/post_gen_project.py`.
`test_docs.py` fails until the three agree. A setting is described once, in `.env.example`: `scripts/settings_doc.py` makes
`docs/settings.md` from it at bake time.

## What's not implemented

- **Hosting.** A bake runs on one host through Docker Compose, and its `scripts/setup.sh` covers secrets, TLS, storage and
  backups there. Nothing provisions the host, and there are no Kubernetes manifests.
