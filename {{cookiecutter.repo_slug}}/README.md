# {{ cookiecutter.project_name }}

{{ cookiecutter.description }}

Generated from [isik-template](https://github.com/isik-kaplan/isik-template).

## Before you start

**[SETUP.md](SETUP.md)** is the checklist of everything to do after generating this project - `.env`, the first
superuser, DNS and TLS, social login providers, the legal documents and more. What follows explains how it works.

**[docs/development.md](docs/development.md)** is for writing code here: the backend conventions,
logging, the starter kit, testing and mutation testing, and the conventions the build enforces.

This app is **not servable at plain `localhost`** - cross-subdomain session/CSRF cookies (shared
across `api.`, `admin.`, `auth.{{ cookiecutter.domain }}`) need a real registrable domain. Add to
`/etc/hosts`:

```
127.0.0.1 api.{{ cookiecutter.domain }} admin.{{ cookiecutter.domain }} auth.{{ cookiecutter.domain }}
```

or point real DNS at these subdomains if deploying to the real domain instead.

## Running it

```
docker compose build
docker compose up -d
```
Split rather than `up -d --build` in one shot: `worker`/`scheduler` share `backend`'s image tag
with no `build:` of their own, and starting them before that build finishes tagging the image can
race compose into trying to pull it instead of using what was just built.
{%- set services = ["database", "backup"] %}{% set _ = services.append("broker") %}
{%- if cookiecutter.storage != "disk" %}{% set _ = services.append("storage") %}{% endif %}
{%- set _ = services.append("backend") %}{% set _ = services.append("worker") %}{% set _ = services.append("scheduler") %}

Brings up `{{ services|join("`, `") }}`, `frontend`, and `server` (nginx,
{%- if cookiecutter.tls_termination == "self" %}
plus `certbot`; `server` is the only service publishing a host port, now on both `80` and `443`).
Visit `https://{{ cookiecutter.domain }}` - see "TLS" below before the very first boot.
{%- else %}
the only service publishing a host port). Visit `http://{{ cookiecutter.domain }}`.
{%- endif %}
`.env` was already created for you at generation time by `scripts/setup.sh` (cookiecutter's own
last step) - see `.env.example`'s own header comment before changing anything in it. Rerun
`bash scripts/setup.sh` by hand later to redo that choice - e.g. to move this same checkout from
local development to a real deployment, which generates strong secrets and prompts for real
domain/SMTP/OAuth/Sentry config instead of leaving `.env.example`'s dev defaults in place.

## The command line

`bin/{{ cookiecutter.repo_slug }}` runs the stack, the backend and the frontend from one name:
`bin/{{ cookiecutter.repo_slug }} up`, `bin/{{ cookiecutter.repo_slug }} migrate`, `bin/{{ cookiecutter.repo_slug }} test web`,
`bin/{{ cookiecutter.repo_slug }} restore --to "2026-12-20 14:05:00+00"`. `bin/{{ cookiecutter.repo_slug }} help` lists every command;
any other word is a management command, run in the backend container. `bin/{{ cookiecutter.repo_slug }} setup` offers
to link it into `~/.local/bin`, after which it is just `{{ cookiecutter.repo_slug }}`.

## Background jobs

Tasks are Celery tasks over RabbitMQ (`broker`), run by `worker`; `scheduler` runs Celery beat
on isik's scheduler, from the tasks declared in `apps/scheduling/declarations.py`; staff pause or run them from the
admin's Scheduled tasks. Every task takes
`base=OnCommitTask`, so it is dispatched once the transaction that asked for it commits, and its
history rows name whoever caused it.

Nothing reloads code on its own, the worker included: after changing the backend, run
`docker compose restart backend worker scheduler`, or a task or webhook handled before that runs the old code.

## Backups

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

## Object storage

Uploads (`FileField`/`ImageField`, anything through `default_storage`) go where
`{{ cookiecutter.config_prefix }}__STORAGE__BACKEND` says, `{{ "disk" if cookiecutter.storage == "disk" else "s3" }}` by default:

- **disk**: under `/media` on the `media` volume, mounted into the backend and the worker, and read-only into
  nginx. Back that volume up.
- **s3**: a bucket, through django-storages. Either the `storage` service, a one-node
  [Garage](https://garagehq.deuxfleurs.fr/) that runs under the `local-storage` compose profile, with its
  data on the `storage_data` volume (back it up), or a provider's (AWS S3, Cloudflare R2, Backblaze B2,
  ...) with `{{ cookiecutter.config_prefix }}__STORAGE__*` pointed at it and the profile left off. `bash scripts/setup.sh`
  asks which and sets both.

The app never creates a bucket - `s3:CreateBucket` is a provisioning permission the web process should
not hold - so `storage/entrypoint.sh` makes sure of the key and the bucket on every start. Only the test
suite makes buckets of its own, so `{{ cookiecutter.config_prefix }}__STORAGE__KEY_CAN_CREATE_BUCKETS` is on in
`.env.example` and off in a deployment. Inspect the bucket by hand on the loopback port Garage publishes:

```
aws --endpoint-url=http://localhost:3900 s3 ls s3://{{ cookiecutter.repo_slug }}/
```

The backend tests cover both backends whichever one runs, so switching the variable switches to tested
code: each pytest worker gets a directory and a bucket of its own (`<bucket>-test-<worker>`) in a real
Garage, never a mock, the way it gets a database of its own. So the tests need the `storage` service up
even where uploads go to disk.

Nothing is public: no URL reaches a stored file without a view deciding who may have it first. The
view answers with `apps.common.files.serve_file()`, and nginx sends the file itself, off the volume or fetched from the
bucket over a presigned URL that lives a minute and never reaches the client:

```python
def download(request, pk):
    report = get_object_or_404(Report, pk=pk, owner=request.user)
    return serve_file(report.file.name, as_attachment=True)
```

So a large download never ties up a uwsgi worker, and ranges work. nginx sends every stored file with
`X-Content-Type-Options: nosniff` and a sandboxing `Content-Security-Policy`, so an uploaded HTML or
SVG file cannot run as a page on the API's origin.

## Rate limits

Three layers, all counting against the same client, and all switched off together by
`{{ cookiecutter.config_prefix }}__RATE_LIMITS__ENABLED=false` (the e2e stack does):

- **nginx** refuses a flood before it reaches anything: `{{ cookiecutter.config_prefix }}__RATE_LIMITS__REQUESTS_PER_SECOND` per
  client (20 unless set), ten seconds' worth at once. The API's refusal is JSON in the throttles' own
  shape, with the CORS headers that let the page read it; a page's is a page. Static files are never
  counted.
- **allauth** limits signing in, signing up, password resets and the like, with its own defaults
  (`ACCOUNT_RATE_LIMITS`).
- **The API** (DRF) limits everyone signed out per address (`{{ cookiecutter.config_prefix }}__RATE_LIMITS__ANONYMOUS`,
  `120/minute`) and everyone signed in per account (`{{ cookiecutter.config_prefix }}__RATE_LIMITS__USER`, `600/minute`). A view
  that has to be stricter names a rate in `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` and says
  `throttle_scope = "<that name>"`, as entering a device's code does (`device_codes`). A refusal is a
  429 with `Retry-After` and `"code": "throttled"`.

**Who the client is** is worked out once, by nginx, and passed to the backend as `X-Client-Ip`
(`apps/common/client_ip.py`), which every limit and the request log read: the address
`{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` entries from the right of `X-Forwarded-For`. A page the frontend renders
fetches from the API as well, from the frontend's own address - so the frontend names the visitor it
renders for (`lib/visitor.ts`), and nginx believes it only alongside `{{ cookiecutter.config_prefix }}__FRONTEND_KEY`, a secret
the two share. nginx refuses to start without one. The frontend's own fetches are not counted by
nginx again, since the page load that made them already was. IPv6 addresses are counted per `/64`,
which one subscriber is handed whole.

**The counts** live in the default cache, which every process and container shares -
`{{ cookiecutter.config_prefix }}__CACHE__BACKEND` says which. `redis` is the `cache` service (the `redis` compose profile)
or a Redis elsewhere at `CACHE__HOST`; nothing in it outlives a restart that matters, counts start again.
`database` is a table in Postgres (`createcachetable`, run by `entrypoint.sh`): nothing more to run, but a
query per counted request, so a busy site wants Redis. Switching needs only the variable and the profile. A cache of each process's own would let a caller make the limit's worth of requests to every
uwsgi process in turn. The backend tests run on a cache of each process's own instead, which they clear
between tests; `apps/common/tests/test_cache.py` checks the configured one is shared.

**In the frontend**, a refused form says how long to wait. A page whose render the API refused goes to
`/too-many-requests`, which offers it again (`lib/tooManyRequests.ts`), rather than rendering what it
was refused as empty.

## TLS

Who terminates TLS is a setting, not a choice made at generation: `COMPOSE_FILE` in `.env` with
`docker-compose.self-tls.yml` after `docker-compose.yml` has nginx do it, without it a load balancer in front does.
This project {% if cookiecutter.tls_termination == "self" %}starts out terminating its own{% else %}starts out behind a load balancer{% endif %}; `bash scripts/setup.sh` asks, and
writes `COMPOSE_FILE`, `{{ cookiecutter.config_prefix }}__HTTP_BIND` and `{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` to match. Either
way nginx stays in front of everything: only who holds the certificate changes.

### nginx terminates it

This project terminates its own TLS: nginx serves `:443` off a certificate the `certbot` service
(see `docker-compose.self-tls.yml`) obtains and renews automatically via Let's Encrypt's HTTP-01 challenge,
which only works once `{{ cookiecutter.domain }}`, `api.{{ cookiecutter.domain }}`,
`admin.{{ cookiecutter.domain }}`, and `auth.{{ cookiecutter.domain }}` resolve, over real DNS, to
this host's public IP. Point DNS there *before* the first `docker compose up -d` - nginx starts
immediately either way (off a throwaway self-signed certificate, see
`{{ cookiecutter.project_slug }}-server/certificate.sh`), but every client sees that placeholder
cert, with a browser warning, until certbot's first real one lands - nginx switches to it within a
minute. Running this locally instead (the `/etc/hosts` setup above) never satisfies that challenge -
expect the self-signed cert there and either accept the browser warning or add it to your local
store yourself, the same way `.env.example`'s dev defaults already assume plain HTTP for local work
in the first place.

A real deployment of this project must be reachable on both `80` and `443` directly - nothing else
is meant to sit in front of it. That is also what `{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` defaults
to (`1`, nginx alone): nginx takes the client to be the address that many `X-Forwarded-For` entries
from the right (see "Rate limits"), so a proxy added in front later has to append to that header and
raise the count by one.

### A load balancer terminates it

This project serves plain HTTP (`:80`) only - it expects a TLS-terminating load balancer or
reverse proxy in front of it in any real deployment (a platform's own (Fly.io/Render/Railway/an
AWS ALB/Cloudflare), or your own nginx/Caddy on the same host), which forwards to this stack's
`server` container and sets `X-Forwarded-Proto` the way
`{{ cookiecutter.project_slug }}-server/template.nginx.conf`'s own comments describe - get that
wrong and `settings.py`'s `SECURE_PROXY_SSL_HEADER` trusts whatever the client sent instead,
which lets anyone choose the scheme of an emailed password-reset link. It must pass the browser's
`Host` through unchanged: nginx answers only this project's names and sets `X-Forwarded-Host` from
`Host` itself, so a balancer that rewrites it gets every request dropped. Add
`docker-compose.self-tls.yml` to `COMPOSE_FILE` instead if you'd rather nginx terminate TLS via certbot,
with no separate proxy to run.

That load balancer has to append to `X-Forwarded-For` rather than replace it, and
`{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` has to count it: nginx takes the client to be the address that
many entries from the right (see "Rate limits"). Unset, it is `2` (the load balancer plus nginx), which `scripts/setup.sh`'s
deployment mode writes for you, adding one per further proxy. `.env.example` sets `1` for local
development, where the browser reaches nginx directly - left at `1` behind a load balancer, every
visitor shares its address and one rate-limit bucket.

nginx publishes on `127.0.0.1` only, which suits a load balancer on the same host. One on another host
(an AWS ALB, say) reaches it once `{{ cookiecutter.config_prefix }}__HTTP_BIND` is set to this host's private address. Firewall
that port to the load balancer alone: a request that reaches nginx directly skips it, so the proxy count
above trusts an `X-Forwarded-For` entry the client wrote, and nginx passes on the client's own
`X-Forwarded-Proto`, letting it choose the scheme of emailed links and OAuth redirects.

### How the frontend reaches the backend

The web app's server renders pages by calling the API itself - checking the session, reading the signed-in
person - and those calls go to `api.`/`auth.{{ cookiecutter.domain }}` *inside* the Docker network, where both names
are aliases of nginx (`docker-compose.yml`, the `server` service). They never leave the host, so what they meet
is nginx itself, not whatever terminates TLS in front of it:

- **A load balancer terminates TLS** (the default): nginx listens on plain http alone, so these calls go to
  `http://` whatever scheme the visitor used, and carry the visitor's scheme in `X-Forwarded-Proto` - the backend
  still sees the request as https, the way it sees the visitor's own.
- **nginx terminates it** (`docker-compose.self-tls.yml`): nginx's port 80 only redirects, so these calls keep the
  visitor's `https://`. The overlay tells the frontend so with `{{ cookiecutter.config_prefix }}_SERVER__TLS__TERMINATION=self`,
  beside nginx's own `{{ cookiecutter.config_prefix }}__TLS__TERMINATION`.

`{{ cookiecutter.project_slug }}-frontend/apps/web/src/lib/requestOrigin.ts` (`fetchOrigin`) and `lib/visitor.ts`
hold this. The symptom when it goes wrong: signing in succeeds, but every page then treats you as signed out -
the browser's own calls work while the server's own fail, which the frontend's log shows as a failed fetch to
`https://auth.{{ cookiecutter.domain }}`. Check that the two `TLS__TERMINATION` values agree with `COMPOSE_FILE`. CI
covers it: the e2e job signs in behind a TLS-terminating proxy with nginx's own https listener taken away
(`e2e/docker-compose.tls-proxy-for-e2e.yml`, `auth/session-behind-a-proxy.spec.ts`).

### Local HTTPS

Some browser APIs exist only in a secure context - WebAuthn/passkeys, service workers, parts of the
clipboard API - so on this stack's plain `http://{{ cookiecutter.domain }}` they are simply undefined.
For local development only:

```
bash scripts/dev-tls.sh
docker compose up -d --force-recreate server frontend
```

It mints a certificate for `{{ cookiecutter.domain }}` and its `api.`/`admin.`/`auth.` subdomains into
`{{ cookiecutter.project_slug }}-server/dev-tls/` (gitignored) - with [mkcert](https://github.com/FiloSottile/mkcert)
if it's installed, so the browser trusts it outright, or self-signed otherwise, which needs a
click-through and still leaves WebAuthn off in Chromium (it refuses any certificate error). It also
adds `docker-compose.dev-tls.yml` to `COMPOSE_FILE` in `.env`, which publishes `:443` (override with
`{{ cookiecutter.config_prefix }}__HTTPS_PORT`) and hands the frontend the CA for its server-side
fetches. Plain HTTP keeps working beside it; `https://{{ cookiecutter.domain }}` is the secure one.
Rerunning it is safe - it keeps a still-valid certificate. Never run it on a real deployment: that
gets its TLS from the proxy in front of it.

{% if cookiecutter.include_mobile %}
The mobile app (`{{ cookiecutter.project_slug }}-frontend/apps/mobile`) isn't part of the compose
stack - it talks to the same backend over plain HTTP, pointed at by two env vars Expo embeds at
build time:

```
cd {{ cookiecutter.project_slug }}-frontend/apps/mobile
EXPO_PUBLIC_API_ORIGIN=http://api.{{ cookiecutter.domain }} EXPO_PUBLIC_AUTH_ORIGIN=http://auth.{{ cookiecutter.domain }} npm run start
```

The iOS Simulator shares this machine's own `/etc/hosts`, so the domain above works as-is. A
physical device or the Android emulator doesn't - point at this machine's LAN IP instead (or
`10.0.2.2` for the Android emulator specifically).

Crashes and errors go to Sentry, or anything that speaks its protocol such as GlitchTip, when a build sets
`EXPO_PUBLIC_SENTRY_DSN`; `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` mirrors
`{{ cookiecutter.config_prefix }}__SENTRY__TRACES_SAMPLE_RATE`, so a trace is sampled with the backend's. Unset, nothing is sent.

Everything a build reads, inlined when it is built; a store build refuses to start without the ones
`apps/mobile/release.config.json`'s `env` names:

| Variable | What it is | Unset |
|---|---|---|
| `EXPO_PUBLIC_API_ORIGIN` | The backend's API origin | Required |
| `EXPO_PUBLIC_AUTH_ORIGIN` | Its auth origin; the web app's is this without `auth.` | Required |
| `EXPO_PUBLIC_SENTRY_DSN` | Where errors are reported | Nothing is sent |
| `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | `{{ cookiecutter.config_prefix }}__SENTRY__TRACES_SAMPLE_RATE` | 0 |
| `EXPO_PUBLIC_NAME_REQUIREMENT` | `{{ cookiecutter.config_prefix }}__ACCOUNTS__NAME_REQUIREMENT` | {{ cookiecutter.name_requirement }} |
{%- if cookiecutter.phone != "excluded" %}
| `EXPO_PUBLIC_PHONE_ENABLED` | `{{ cookiecutter.config_prefix }}__ACCOUNTS__PHONE__ENABLED` | {{ "true" if cookiecutter.phone_enabled == "on" else "false" }} |
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
| `EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED` | `{{ cookiecutter.config_prefix }}__LEGAL_DOCUMENTS__ENABLED` | {{ "true" if cookiecutter.legal_documents != "none" and cookiecutter.legal_documents_enabled == "on" else "false" }} |
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
| `EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED` | `{{ cookiecutter.config_prefix }}__PERSONAL_ACCESS_TOKENS__ENABLED` | {{ "true" if cookiecutter.personal_access_tokens == "on" else "false" }} |
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
| `EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED` | `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ENABLED` | {{ "true" if cookiecutter.social_login == "on" else "false" }} |
| `EXPO_PUBLIC_SOCIAL_LOGIN_ONLY` | `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY` | {{ cookiecutter.social_login_only|lower }} |
| `EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS` | The native buttons shown: google, apple | None |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google's Web application client, which native sign-in asks for a token | Google's button fails |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google's iOS client | Google's button fails on iOS |
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
| `EXPO_PUBLIC_BILLING_ENABLED` | `{{ cookiecutter.config_prefix }}__BILLING__ENABLED` | {{ "true" if cookiecutter.billing == "on" else "false" }} |
| `EXPO_PUBLIC_BILLING_ENTITLEMENTS` | `{{ cookiecutter.config_prefix }}__BILLING__ENTITLEMENTS` | None: a purchase opens nothing until the backend grants it |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat's public SDK key for the App Store | Nothing is sold on iOS |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | RevenueCat's public SDK key for Google Play | Nothing is sold on Android |
{%- endif %}

The native Google/Apple sign-in buttons show when `EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS` (inlined at
build time, like the two origins above) names `google` or `apple` - set it to the backend's own
`{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS`; `EXPO_PUBLIC_SOCIAL_LOGIN_ONLY` mirrors `..._SOCIAL_LOGIN__ONLY`
the same way. With sign-in through providers only, the app signs in only through these two, so a project
whose providers are all OpenID Connect signs in on the web alone. They (`apps/mobile/lib/nativeSignIn.ts`)
need a custom dev client, not Expo Go - `npx expo run:ios` / `npx expo run:android` (or an EAS development build) after adding
your own real credentials. Google wants one OAuth client per platform, all in the same Google Cloud project:

- **Web**: the backend's, its ID and secret in `{{ cookiecutter.config_prefix }}__OAUTH__GOOGLE__CLIENT_ID` and `..._CLIENT_SECRET`. The
  app asks Google for a token for this client, so its ID is also `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- **iOS**: its ID in `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`; `app.config.ts` registers its reversed form as the app's URL scheme.
- **Android**: the app's package and signing certificate's SHA-1 - nothing to set here, Google finds it by those.

For Apple, a provisioning profile with the Sign in with Apple capability enabled. Until those exist, the
buttons render but the native pickers will fail to open.

`EXPO_PUBLIC_NAME_REQUIREMENT` mirrors `{{ cookiecutter.config_prefix }}__ACCOUNTS__NAME_REQUIREMENT` the same way, so the
app's signup asks for the names the backend does; unset, both use the answer given at generation.

Push needs a development build too. The app asks to notify once signed in, registers the phone's own APNs or
FCM token with the backend (not an Expo push token) and forgets it at logout; a tapped push opens the
Notifications screen. iOS needs the Push Notifications capability on its provisioning profile; Android needs
Firebase's `google-services.json`, named by `GOOGLE_SERVICES_FILE` at build time. A development build's APNs
token is the sandbox's, so it registers as such.
{% endif %}
## Translations

`npm run lint` (in `{{ cookiecutter.project_slug }}-frontend/`) fails while the code uses a key the English catalogs lack, or
they hold one nothing uses. A key handed to `t` as a value rather than written in the call is invisible to it: list
it in that app's `i18next.config.ts` under `preservePatterns`.
{% if cookiecutter.languages.split(',')|length > 1 %}
Every string is authored in English; `languages` also named {{ cookiecutter.languages.split(',')[1:]|map('trim')|join(', ') }}, so `post_gen_project.py` already scaffolded real, empty catalogs for
{{ 'them' if cookiecutter.languages.split(',')|length > 2 else 'it' }} at generation time (its own
printout named the exact files) - fill in the backend `locale/<lang>/LC_MESSAGES/django.po` and the
frontend `locales/<lang>/*.json` files before shipping that language. A signed-in user's language
preference (`User.language`, editable from the profile page) picks between whatever `LANGUAGES`
ends up configured with; a visitor with no preference gets their browser's own language instead.
{% endif %}
Every catalog ships, but people see and pick only the offered ones: `{{ cookiecutter.config_prefix }}__LANGUAGES__OFFERED`
lists them (`en,tr`; empty offers all, and the default is always among them), or `site` leaves the choice to staff
in the admin's Settings. A saved choice no longer offered gives way to the browser's or the phone's own language.

The mobile app stays signed in `{{ cookiecutter.config_prefix }}__ACCOUNTS__APP_SESSION_DAYS` ({{ cookiecutter.app_session_days }}) days without being
used; using it renews that. `0` keeps it signed in until they sign out, and `site` makes it staff's to change.
Browser sessions keep Django's own two weeks.

## Sensitive actions and locking sign-in down

Acts that change who can get into an account (adding, removing or promoting an email, setting a first
password, connecting or disconnecting a provider, ending another session) ask the person to prove it
is them again first: the API answers with `X-Reauthentication-Required: 1`, and the frontend sends
them to `/auth/prove` and back. A proof is spent by the one act it was asked for. Somebody with a
password types it; somebody who signed up through an OpenID Connect issuer, or Google with its session
age claims on (`OAUTH__<ID>__FRESH_SIGN_IN`), signs in there again (it has to report a fresh
`auth_time`); anybody without a password can also set one from an emailed
link. With `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY` (sign-in through providers only, see SETUP.md) nobody has a
password here, so a code emailed to a verified address takes the password's place and no link sets one. In the app,
somebody with Apple linked can also confirm through Apple's own sheet: its token carries a nonce the server issued
and a fresh `auth_time`. Google's free sign-in library puts no nonce in its token, so Google is not offered there. `apps/users/tests/test_reauthentication_gate.py` fails until every routed write is classified
as gated or not an act.

For an incident, **Site settings** in the admin holds a "who may sign in" ladder (everyone, staff,
superusers only). Raising it signs out everybody it excludes straight away and refuses them on both
the password and the social sign-in; only a superuser can choose the top rung.

## Two-factor authentication

People add an authenticator app or a passkey on their profile; recovery codes come with the first one.
`{{ cookiecutter.config_prefix }}__MFA__ENABLED=false` hides it all and stops asking for it at sign-in, keeping what people set up.

`{{ cookiecutter.config_prefix }}__MFA__REQUIRED` says who must have one: `off`, `superusers`, `staff` (staff and superusers), `everyone`,
or a dotted path to a rule of your own - a `Q` over users, or an argless function returning one or a queryset of
users (`apps.users.mfa_rules.billing_admins`, say). A bad value stops the deploy (system check `users.E101`).
Anybody whose **Require two-factor sign-in** setting is on, which staff may force, must have one too. Signed in
without one, they reach only `users/me`, signing in and out, proving it is them, and the factors themselves:
everything else answers 403 with `X-Second-Factor-Required: 1` and code `second_factor_required`, and web and
mobile send them to set one up. `{{ cookiecutter.config_prefix }}__MFA__REQUIRED_FROM` (YYYY-MM-DD) gives people until that day: before it they
see a banner, and the daily `remind_of_second_factor` task tells each of them once when the rule starts to
cover them, a week before and the day before, by mandatory notices.

A token never proves a second factor itself. With `{{ cookiecutter.config_prefix }}__MFA__PAUSE_TOKENS=true`, the personal access tokens
and application tokens of somebody who must have one and doesn't answer 403 until they set one up; off, tokens
made earlier work until they expire. Whoever holds `users:manage:user` can **Reset 2FA** on a person's admin
page, for somebody who lost their phone: it deletes their factors and recovery codes, after a fresh proof, is
audited (`mfa.reset`), and the person is told whatever they chose to hear about.

## Deleting an account

Anybody may delete their own account, superusers included, from Profile > Account details on the web or
Profile > Delete account in the app. It asks for a fresh proof first. Asking signs them out everywhere and
revokes their personal access tokens and every application's tokens at once; the account itself is deleted
`{{ cookiecutter.config_prefix }}__ACCOUNTS__DELETION_AFTER_DAYS` (14) days later, and signing back in before then cancels
it. Both are told by mail. `{{ cookiecutter.config_prefix }}__ACCOUNTS__SELF_DELETION=false` takes that away: the web and
the app hide it and the API refuses it with a 403. Set to `site`, it and the days are staff's to change in the
admin's Settings, with no restart.

These work that way: `MFA__REQUIRED` (with `MFA__REQUIRED_FROM` and `MFA__PAUSE_TOKENS`),
`ACCOUNTS__SELF_DELETION` (with `ACCOUNTS__DELETION_AFTER_DAYS`), `ACCOUNTS__APP_SESSION_DAYS`,
`LANGUAGES__OFFERED`{% if cookiecutter.oauth_provider != "excluded" %} and `OAUTH_PROVIDER__MODE`{% endif %}. Any other value fixes
them, and the admin shows that value greyed out, as set in the server configuration.

Staff holding `users:delete:user` (superusers hold it) delete somebody else's account from the admin's person
page, after a fresh proof. That is immediate, with no grace period: nobody is there to change their mind by
signing in. Nobody deletes their own account this way, and only a superuser deletes a superuser's. It is
audited as `accounts.deleted_by_staff`, naming the staff member.

`{{ cookiecutter.config_prefix }}__ACCOUNTS__DELETION` says what deleting does, `{{ cookiecutter.account_deletion }}` here by default:

- `erase`: the account goes, with everything of theirs and the history of all of it.
- `anonymize`: the account stays, inactive and nameless, so what it did stays attributed to it. Its addresses,
  social accounts, factors, sessions, tokens, applications{% if cookiecutter.webhooks == "users" %}, webhook endpoints{% endif %} and devices go, and the
  personal fields are cleared in its history too.

Both are isik's (`isik.django.apps.accounts`); which rows go and which stay is `apps/users/erasures.py`, and a
model with a key to the user model that neither cascades nor is registered there fails `check`. For a backend
of your own, any class with `delete(user)`, set `ISIK["DJANGO"]["ACCOUNTS"]["DELETION_BACKEND"]` in settings.py.
Due accounts are deleted hourly (beat, `manage.py delete_due_accounts`).

{% if cookiecutter.oauth_provider != "excluded" -%}
## Signing in to other apps with this one

`apps/oauth_provider` makes this project an OAuth 2.0 / OpenID Connect provider through
django-oauth-toolkit, served at `auth.<domain>/o/` and switched by `OAUTH_PROVIDER__MODE` (off,
approval or auto - see SETUP.md). Its tables exist whatever the mode, and while it is off every one
of its routes answers 404. Two flows are offered: the authorization code flow with PKCE, for a website
or an app that can open a browser and be sent back, and the device code flow (RFC 8628), for a command
line that can only show a code. DOT's dynamic client registration, introspection and its own unstyled
pages are not routed: `apps/oauth_provider/urls.py` names every route DOT ships as served or not, and a DOT
upgrade that adds or drops one fails startup (`oauth_provider.E002`/`E003`) until somebody decides. DOT's consent screen redirects to `/auth/oauth/authorize`, the frontend's page,
which posts the answer straight back. A signed-out person goes through the ordinary sign-in first, and
`next` lets sign-in return to that one authorize endpoint and nowhere else off-site.

A device posts its client id to `auth.<domain>/o/device-authorization/`, shows the person the code and
the link it is handed (the frontend's `/device`), and polls `/o/token/`. Whoever enters the code there
decides for their own account, and the device's next poll gets one token: the code is spent by it,
and is the client's that asked for it alone (`apps/oauth_provider/device_codes.py` - DOT would mint a
token for an authorized code every time it was presented, to any client). A device application is
registered as public, with no redirect URIs: it keeps no secret and is sent back nowhere.

Anybody signed in registers an app at `/applications` - DOT's own `Application`, swapped for
`apps.oauth_provider.models.Application`, which carries its review state and the scopes it asks for.
In approval mode it waits for a superuser (the admin's App approvals) before it signs anybody in; in auto
mode it is approved for what it asks the moment it is registered. A superuser can withdraw one, its
owner can switch it off, and either takes every token it holds down with it; the other superusers are told
(`application_taken_down`, which they may mute). The profile's Apps tab
lists the apps a person let in, with a way to shut each one out (revoking its refresh tokens too).
Those moves are `apps/oauth_provider/services.py`'s alone: triggers refuse an approval, or an approved
scope, written from anywhere else - a shell, a stray `update()` - and check constraints
keep DOT's own columns from skipping the consent question or naming a grant this project does not
serve. Expired
tokens and spent grants are deleted daily (beat, `manage.py clear_expired_tokens`).

Beyond signing somebody in, an app can ask to act for them on the API. Its scopes are this project's
permissions (`apps/users/permissions.py`, the `where:action:what` names), and only the delegatable
ones: a superuser approves which an app may ask for, each person chooses on the consent page, and a
token can only ever use what both its person holds and they let it have - a superuser's token holds no
more than it was let have either. The API takes a token only on the actions a viewset names in
`token_actions`, so a new endpoint is closed to apps until somebody decides otherwise.

{% endif -%}
{% if cookiecutter.personal_access_tokens != "excluded" -%}
## Personal access tokens

The profile's Tokens tab makes a token for somebody's own scripts - `Authorization: Bearer pat_...`
calls the API as them, with no app and no browser involved. It acts the same way an app's token does:
only on `token_actions`, only with the scopes it was given (the delegatable permissions its owner
holds), and never with more than its owner holds when it is used. It lasts 7, 30, 90 or 365 days, or
until it is deleted. Making one asks the person to prove it is them, the token is shown once, and only
its SHA-256 is stored (`apps/users/personal_access_tokens.py`); a token of somebody deactivated or
shut out by the sign-in ladder is refused.

`{{ cookiecutter.config_prefix }}__PERSONAL_ACCESS_TOKENS__ENABLED` switches them; off, none is made, listed or accepted -
a token made earlier stops working until they are switched back on - and the profile hides them. The tables
stay, so switching is a restart.

{% endif -%}

## Notifications

Built on isik's notifications app; every one of its tables is this project's own, in
`apps/notifications/models/`. A kind is declared in `apps/notifications/kinds.py`, and nothing raises a
kind that isn't there (`REQUIRE_DECLARED_KINDS`). Most are written by the database: `@notifies(...)` on a
model compiles to a trigger that inserts the notice in the same transaction as the change, so a raw
`UPDATE` notifies too. Fan-out then turns each notice into deliveries - the inbox (the profile's
Notifications tab), email (`templates/notifications/<kind>/`, in the recipient's language){% if cookiecutter.webhooks != "excluded" %}, webhooks{% endif %}
and push to phones, once it has credentials.

- **The owner's own:** a personal access token made or revoked, an application approved or withdrawn.
- **Signed out by the sign-in ladder:** one notice per person shut out, by inbox and email.
- **Account changes:** allauth mails these itself; `account_changed` copies them into the inbox, which
  somebody may turn off on the Notifications tab. Security notices can't be turned off.
- **allauth's mail is recorded, not queued:** a reset link has to go out now, so the account adapter
  sends it as before and `record_email` writes it to the ledger afterwards, keyed by its task so its
  retries are attempts at one delivery. Nothing of the message is kept. A mail allauth adds later has
  no kind in `RECORDED_MAIL` and goes out unrecorded; a test fails until it gets one.
- **Staff can decide one person's notification for them:** `force_subscription(user, kind, enabled=...,
  source=STAFF, reason=...)` locks it on or off; the person sees it locked, and why, and is told by the
  mandatory `notification_settings_forced`. `release_subscription(...)` gives them their own choice back.

**Push to phones** goes straight to APNs and FCM over HTTP/2, with no SDK or middleman: set
`{{ cookiecutter.config_prefix }}__PUSH__*` (`.env.example`) and push is on for every kind sent on it. Each of a
person's phones is a `Device`, which the app registers at `/v0/notifications/devices/` with the phone's own
token at every start and forgets at logout; a token Apple or Google says is dead turns its device off. A
push says the kind's label and message; one about a token or an application says its label alone
(`PRIVATE_PUSH`), so what somebody named them stays off lock screens. Every push sets the app's badge to the
unread inbox count.

**Push to browsers** is the same channel: set `{{ cookiecutter.config_prefix }}__PUSH__WEB__VAPID_KEY` and the
profile's notifications page offers to turn this browser's notifications on. The browser subscribes with the key's
public half (`/v0/notifications/devices/web-push-key/`) and registers its subscription as a `Device`;
`public/push-sw.js` shows each push and opens the inbox when it's clicked. Signing out forgets this browser.

Each kind declares its `label`, `description` and `message` in `kinds.py`, rendered in the request's
language: `/v0/notifications/kinds/` lists every kind with what the caller gets of it and whether they may
change it, and every inbox item carries its sentence, so a client needs no text of its own for either.

Fan-out, the reaper (retries due, stranded deliveries) and pruning run from `scheduler`'s beat
(isik declares them; `apps/scheduling/declarations.py` changes any).
{% if cookiecutter.webhooks != "excluded" %}
**Webhooks** ({% if cookiecutter.webhooks == "staff" %}the deployment's, seen by staff and registered by holders of `notifications:manage:webhook_endpoint`{% else %}each user's own, sent only that user's notices{% endif %}): `/v0/notifications/endpoints/`.
Registering or editing one asks somebody to prove it is them, and its secret is shown once. Each delivery
is signed in `X-{{ cookiecutter.project_slug.replace("_", "-") }}-Signature` - the slug, not the display
name, since receivers verify by it - and carries an `Idempotency-Key`. An endpoint resolving to a private,
loopback or link-local address, this deployment's own services included, is refused when it's sent to.
{% endif %}
## Features and settings

Built on isik's features app, its tables this project's own in `apps/features/models/`. Everything is
declared in `apps/features/declarations.py`:

- **Features** a person is granted - by staff, or as a trial that ends (`grant(user, FEATURE,
  source="trial", expires_at=...)`). Grants are a ledger: revoked, never edited or deleted. A feature that unlocks
  no setting must be checked where its module loads, or `isik.E017` refuses it: `requires_feature(FEATURE)` or
  `HasFeature(FEATURE)` do, and a bare `has_feature()` in a serializer or helper needs `checks_feature(FEATURE)`
  beside it.{% if cookiecutter.billing != "excluded" %} A store
  subscription is one too: RevenueCat's webhook (`/v0/inbound/revenuecat/`) grants the feature each entitlement maps
  to (`BILLING__ENTITLEMENTS`), until the period paid for ends plus `BILLING__LEEWAY_HOURS`, under the
  subscription's own reference, so a renewal or a cancellation settles the same grant. The app gates on the
  backend's features, never the store's, so the store can be swapped behind isik's `BillingBackend`.{% endif %}
- **Settings** a person chooses, within a feature or not, each a column on `UserOverrides`, so adding one is a
  migration. {% if cookiecutter.personal_access_tokens != "excluded" %}`token_lifetime_days` is the most days a
  new personal access token may work for (empty, the default: no limit, so one may never expire); {% endif %}`two_factor_required` keeps the last second factor from being removed, and changing
  it asks for a fresh proof.
- **Effects** are values a feature changes, each model of them a subclass of isik's `AbstractFeatureEffect` with
  one row per feature and a baseline row for holding nothing. A column it leaves empty inherits the baseline, and
  a person's value combines the features they hold (`WebhookLimits.for_holder(user)`). Staff set them on a
  feature's admin page, and mark a feature offered to let anybody read what it gives
  (`/v0/feature-summaries/<name>/`, as for a pricing page); `/v0/users/me/feature-effects/` gives a person theirs.{% if cookiecutter.webhooks == "users" %}
  `WebhookLimits` is one: how many webhook endpoints a person may register.{% endif %}
- **Staff force a setting** with `force_setting(user, name, value, source=STAFF, reason=...)`; the
  person's own value is kept for `release_setting(...)`. Who forced what, when and why is
  `UserOverrides`' history.

`/v0/settings/` lists each setting with its value and why it is that value, and takes a change under the
version it read (If-Match); `/v0/features/` lists what a person has. The profile's Settings tab is one
component reading both. A grant ending changes things with no write, so a sweep says so: one runs at the
next boundary a grant has (`SWEEP: "next_boundary"`), with beat running it hourly as a backstop. Deleting a person erases their grants and settings, with
their history, in the same transaction.

## Permissions

`apps/users/permissions.py` declares every permission there is, as `where:action:what` - written into
`auth_permission` on every migrate, and the only thing `has_perm` answers about
(`apps.users.backends.permissions.PermissionsBackend`, which also expands what each one `requires`). A
superuser holds them all; anybody else holds what was granted. Granting follows one rule
(`apps/users/granting.py`): you may hand on only what you hold yourself, and only staff holding
`users:grant:rights` grant anything at all. Groups (`apps.users.models.Group`, the project's own rather than
`auth.Group`) give everybody in them their permissions; putting somebody in one is a grant of what it gives.

Being staff is a rank for reading, not for changing: staff see the site settings, the scheduled tasks{% if cookiecutter.webhooks == "staff" %} and the
webhook endpoints{% endif %}, and a change takes `users:manage:site_settings`, `scheduling:manage:scheduled_task`{% if cookiecutter.webhooks == "staff" %} or
`notifications:manage:webhook_endpoint`{% endif %}. None of these can be handed to a token.

## The admin

`admin.{{ cookiecutter.domain }}` is the web app too, not Django's admin, which is not installed: the proxy
(`apps/web/src/proxy.ts`) serves `src/app/admin/` there and sends any other path back to the app, whose
`/admin/...` addresses lead the other way. It shows each visitor the parts they may use: **People** (everybody's
account, for staff and holders of `users:manage:user`, who may also deactivate somebody, change what they may do and
put them in groups), **Groups**, **App approvals** (superusers, while the OAuth provider is on), **Site settings** and
**Scheduled tasks** and **Legal documents** (staff read them; changing them takes their permission). Signing in there is the app's own page, which with `SOCIAL_LOGIN__ONLY` still takes a superuser's password.

## Legal pages and cookies
{%- if cookiecutter.legal_documents == "excluded" %}

This bake left the legal documents out: no documents app, no `/docs/legal` pages, and signup agrees to nothing.
{%- if cookiecutter.__attachments != "excluded" %} The
attachments API and the admin's **Attachments** and **Libraries** stay, under `attachments:manage:attachment`, switched
by `{{ cookiecutter.config_prefix }}__ATTACHMENTS__ENABLED`.
{%- else %} It
left the attachments out too: no uploads, no rich-text editor, and no `attachments:manage:attachment`.
{%- endif %}
{%- else %}

The bake asks which legal documents signup agrees to and declares them in `apps/documents/declarations.py`, one
`LegalDocument` each with its slug and title; each gets a row after `migrate`, and the web and mobile apps list them from
`GET /v0/documents/`, titled in the reader's language. Their text lives in the database (isik's documents app, owned here as
`apps.documents`): numbered versions per document, a draft until published and frozen after, one rich text per language in
the Tiptap editor's own JSON, checked against the schema `apps/web/scripts/tiptap-schema.ts` writes from the editor's
extensions. Staff read them in the admin's **Legal documents**; `documents:manage:legal` drafts, publishes (optionally
ahead of an "in force from" date) and deletes drafts. Each document's page shows the version in force, falling back
to English, offers every published version as a Markdown or plain-text download, and says a document has not been
added yet while nothing is published. The footer links every document; signup (password or social, web and mobile)
says continuing means agreeing to them, and records an `Acceptance` of each version in force, in the language read.
The template ships no legal text - [SETUP.md](SETUP.md) covers writing or generating it.
{%- endif %}

There is no cookie banner because nothing needs one: the session and CSRF cookies are strictly necessary, and the
theme, kept in local storage, is a choice the visitor made. Both kinds need disclosing, not consent, so the footer
carries a one-line disclosure linking to its own page, `/docs/storage`, rendered from
`apps/web/src/legal/storage.json`. `e2e/playwright/tests/legal/storage-disclosure.spec.ts` signs up, signs in and walks
the app, then fails on any cookie or storage key that list leaves out.

Adding analytics, advertising, embedded third-party content or anything else not strictly necessary means consent
first, under GDPR and the ePrivacy rules, before anything is set:

- Add a consent banner (shadcn's dialog or drawer, in `components/base/`, will do) with accept and reject offered
  equally, and keep the choice in a cookie or local storage key of its own, itself listed in `storage.json`.
- Expose the choice through one provider in `app/layout.tsx`, beside `SiteFooter`, and load every non-essential
  script only from a component that renders once consent is given (`next/script` inside it), never from the page
  head.
- Let people change their mind: a "cookie settings" link in `SiteFooter` that reopens the banner, and removal of
  whatever the refused category had already set.
- List each new item in `storage.json` with its purpose. The e2e spec above keeps failing until you do, which is the
  point - and update the privacy policy to name the service and what it receives.

No consent hook ships with the template: with nothing to gate, it would be code no test can give a reason to exist.
