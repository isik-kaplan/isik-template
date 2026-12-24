{%- set extra_languages = cookiecutter.languages.split(',')[1:] | map('trim') | list -%}
# Setting up {{ cookiecutter.project_name }}

Everything to do after generating this project, in order. [docs/INDEX.md](docs/INDEX.md) explains how the pieces work;
this is the checklist.

- [ ] [Reach the app on its domain](#1-reach-the-app-on-its-domain)
- [ ] [Write `.env`](#2-write-env)
- [ ] [Sign in as the first superuser](#3-sign-in-as-the-first-superuser)
- [ ] [DNS and TLS](#4-dns-and-tls)
{%- if cookiecutter.social_login != "excluded" %}
- [ ] [Social login providers](#5-social-login-providers) (optional)
{%- elif cookiecutter.oauth_provider != "excluded" %}
- [ ] [Signing in from other apps](#5-signing-in-from-other-apps) (optional)
{%- endif %}
- [ ] [Email, storage and error reporting](#6-email-storage-and-error-reporting)
- [ ] [Legal documents](#7-legal-documents)
- [ ] [Cookies and consent](#8-cookies-and-consent)
{%- if extra_languages %}
- [ ] [Translations](#9-translations)
{%- endif %}
{%- if cookiecutter.include_mobile %}
- [ ] [The mobile app](#10-the-mobile-app)
{%- endif %}

## 1. Reach the app on its domain

Session and CSRF cookies are shared across the app, `api.`, `admin.` and `auth.{{ cookiecutter.domain }}`, so it needs a
real registrable domain and is never served at plain `localhost`. Locally, add to `/etc/hosts`:

```
127.0.0.1 {{ cookiecutter.domain }} api.{{ cookiecutter.domain }} admin.{{ cookiecutter.domain }} auth.{{ cookiecutter.domain }}
```

Then `docker compose build && docker compose up -d`, and open
{% if cookiecutter.tls_termination == "self" %}`https://{{ cookiecutter.domain }}`{% else %}`http://{{ cookiecutter.domain }}`{% endif %}.

## 2. Write `.env`

Generation already ran `scripts/setup.sh` once. Without a terminal it copied `.env.example`, whose values work for
local development as they are. Rerun it whenever the checkout's purpose changes:

```
bash scripts/setup.sh
```

- **Local development** keeps `.env.example`'s values.
- **A real deployment** generates strong secrets (`SECRET_KEY`, `CREDENTIAL_KEY`, `FRONTEND_KEY`, the
  database, broker, cache and superuser
  passwords) and asks for the domain, SMTP, object storage{% if cookiecutter.social_login != "excluded" %}, social login credentials{% endif %} and Sentry.

Every variable is described in [docs/settings.md](docs/settings.md). Keep `.env` out of version control.

## 3. Sign in as the first superuser

Every backend start runs `manage.py setup`, which creates a superuser from
`{{ cookiecutter.config_prefix }}__SETUP__SUPERUSER__*` when none exists yet. Locally that is `admin` /
`admin-change-me`; a deployment's `setup.sh` run prints a generated password once. Sign in at
`https://admin.{{ cookiecutter.domain }}/` (or `http://` locally) and change the password straight away. Another one
can be made by hand with:

```
docker compose run --rm backend python manage.py createsuperuser
```

To make two-factor authentication required, for staff, everyone or a rule of your own, set
`{{ cookiecutter.config_prefix }}__MFA__REQUIRED` and, to give people time,
`{{ cookiecutter.config_prefix }}__MFA__REQUIRED_FROM` (see [two-factor authentication](docs/two-factor.md)). Set up your own
authenticator app or passkey first if the rule covers you.

## 4. DNS and TLS

`setup.sh` asks who terminates TLS (`COMPOSE_FILE`; [TLS and proxies](docs/tls.md) explains both).

**nginx terminates it.** Through the `certbot` service. Before the first `docker compose up -d` on a
server, point `{{ cookiecutter.domain }}`, `api.`, `admin.` and `auth.{{ cookiecutter.domain }}` at its public IP: Let's Encrypt's HTTP-01
challenge needs them resolving, and until it succeeds nginx serves a throwaway self-signed certificate. Ports `80` and
`443` must reach the host directly. `{{ cookiecutter.config_prefix }}__TLS__ACME_EMAIL` receives Let's Encrypt's expiry notices.

**A load balancer terminates it.** nginx serves plain HTTP behind it. Point the
four names (`{{ cookiecutter.domain }}`, `api.`, `admin.`, `auth.`) at that proxy, have it forward to the `server` container
with `X-Forwarded-Proto` and `X-Forwarded-Host` set, and append to `X-Forwarded-For` rather than replace it.
`{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` counts the proxies (2 behind one load balancer, which
`setup.sh` writes). [TLS and proxies](docs/tls.md) explains why each of these matters, and how to get local HTTPS for
passkeys with `scripts/dev-tls.sh`.

{% if cookiecutter.social_login != "excluded" -%}
## 5. Social login providers

{% if cookiecutter.social_login_only -%}
Required: this project signs in through providers only
(`{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY`, on when it was generated), and outside DEBUG the backend
refuses to start until one is listed.
{%- else -%}
Optional: with none configured, sign-in is email and password only.
{%- endif %} To offer some, list their allauth
provider ids in `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS`, e.g. `google,github`. The backend and the web
frontend both read it at startup, so adding one later is a change to `.env` and a restart, not to the
code. Startup refuses an id allauth doesn't ship.

Then register an OAuth application with each provider and put its credentials in `.env` (`setup.sh`
asks for both). A provider without credentials still shows its button, but its flow cannot complete.

- **Most providers**: `{{ cookiecutter.config_prefix }}__OAUTH__<ID>__CLIENT_ID` and `..._CLIENT_SECRET`, `<ID>` being the
  provider id upper-cased. Redirect URI: `https://auth.{{ cookiecutter.domain }}/v0/provider-callback/<id>/login/callback/`.
- **OpenID Connect** (your own identity provider, or several): list each issuer as `openid_connect:<issuer>`,
  e.g. `openid_connect:corp`, lowercase. Its variables are named for the issuer, `..._OAUTH__CORP__CLIENT_ID`,
  `..._CLIENT_SECRET` and `..._SERVER_URL` (the issuer's URL), and `..._NAME` names its button. Redirect URI:
  `https://auth.{{ cookiecutter.domain }}/v0/provider-callback/oidc/<issuer>/login/callback/`. The frontend has
  no brand icon for one;
  `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ICONS=corp=<url or path>` gives it one.

`{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ADMIN_ONLY`
lists those whose button shows only on the admin's sign-in page, such as a company's own identity provider
beside the ones customers use. It decides where the button shows, nothing more: anybody with an account
connected to that provider still signs in through it.

`{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY=true` turns passwords off: no password login, signup, reset or
change, on the web or in the app (whose build reads `EXPO_PUBLIC_SOCIAL_LOGIN_ONLY`). Proving it is you before a
sensitive act takes a code emailed to a verified address instead. A superuser still signs in to the admin with a
password, and only there, so a provider outage never locks the deployment out. Turning it on later, an existing
account signs in only through a provider it already connected (Profile, Connections): an address match alone
connects nothing, by allauth's default.

Use `http://` in the redirect URI for a local stack without TLS. A first sign-in through a provider lands on a
"finish signing up" page, where the person gives the names this project asks for and sees the legal documents
they agree to.

{% elif cookiecutter.oauth_provider != "excluded" -%}
## 5. Signing in from other apps

{% endif -%}
{% if cookiecutter.oauth_provider != "excluded" -%}
### Other apps signing in with this one

{% if cookiecutter.social_login != "excluded" %}The other direction, also optional{% else %}Optional{% endif %}: this project as an OAuth 2.0 / OpenID Connect provider, so other apps offer
"Sign in with {{ cookiecutter.project_name }}". Anybody signed in registers their own app, up to
`..._APPLICATIONS_PER_USER` (10), and `{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__MODE` decides what happens next
(this project was generated starting at **{{ cookiecutter.oauth_provider }}**):

- **off**: nothing of it is served.
- **approval**: a new app waits until a superuser approves it, in the admin's App approvals, and with it which of the
  permissions it asked for it may ask people for.
- **auto**: a new app is approved for everything it asks for the moment it is registered.

Any mode but off needs `{{ cookiecutter.config_prefix }}__OAUTH_PROVIDER__SIGNING_KEY`, the RSA key id_tokens are signed with
(`setup.sh` generates one). An app is pointed at the discovery document,
`https://auth.{{ cookiecutter.domain }}/o/.well-known/openid-configuration`, and uses the authorization code flow with PKCE -
or, registered as a device, shows people a code to enter at `https://{{ cookiecutter.domain }}/device`, the way a command
line signs in. Every person is asked once, on this project's own page, before an app sees anything, and can take that
back from their profile.

{% if cookiecutter.personal_access_tokens != "excluded" -%}
Personal access tokens need none of this: whatever the mode, anybody signed in can make one for their own scripts on
the profile's Tokens tab.

{% endif -%}

{% endif -%}
## 6. Email, storage and error reporting

{% if cookiecutter.email == "smtp" -%}
- **Email.** With `DEBUG=true` mail is printed to the backend's log. A deployment needs
  `{{ cookiecutter.config_prefix }}__EMAIL__SMTP__*`, or verification and password reset links go nowhere.
{%- endif %}
{%- if cookiecutter.phone != "excluded" and cookiecutter.sms == "twilio" %}
- **SMS.** With `DEBUG=true` texts are printed to the backend's log. A deployment needs
  `{{ cookiecutter.config_prefix }}__SMS__TWILIO__*`; without them the backend refuses to start.
{%- endif %}
- **Object storage.** `setup.sh` asks where uploads go and sets `{{ cookiecutter.config_prefix }}__STORAGE__*` and
  `COMPOSE_PROFILES` to match. On disk, back up the `media` volume; in the bundled Garage, the
  `storage_data` volume; with a provider, create the bucket yourself.
- **Backups.** On from the first boot with `DEBUG` off, into this host's `backups` volume. `setup.sh` asks
  for a remote, which keeps a copy if the host is lost, and generates its passphrase: keep that passphrase
  somewhere besides this host, since the remote copy can't be read without it. See [backups](docs/backups.md).
- **Error reporting.** `{{ cookiecutter.config_prefix }}__SENTRY__DSN` (backend) and `NEXT_PUBLIC_SENTRY_DSN`
  (browser, read at build time) switch Sentry on; GlitchTip, or anything else that speaks Sentry's protocol, works the
  same. Neither sets a cookie.
{%- if cookiecutter.include_mobile %} The mobile app's is `EXPO_PUBLIC_SENTRY_DSN`, read at build time.{% endif %}

## 7. Legal documents

{% if cookiecutter.legal_documents == "excluded" -%}
The bake left the legal documents out: there is no documents app, no legal pages, and signup asks no one to agree to
anything.{% if cookiecutter.__attachments != "excluded" %} The admin's Attachments and Libraries stay, for images, under the
`attachments:manage:attachment` permission.{% else %} The attachments and the rich-text editor are left out too.{% endif %}
Adding documents later means baking again with a `legal_documents` answer and carrying the documents app (and, if it
was left out, the attachments app) across.
{%- elif cookiecutter.legal_documents != "none" -%}
Each legal document is served at `https://{{ cookiecutter.domain }}/docs/legal/<slug>`. Every page's footer links them,
and every signup, by password or social login, is told that continuing means agreeing to them. No legal text ships:
you write it in the admin, at `https://admin.{{ cookiecutter.domain }}/documents`.

**Which documents.** `{{ cookiecutter.project_slug }}/apps/documents/declarations.py` declares them, from the bake's
answer: one `LegalDocument` each, with its slug and its title. It is the one list the pages, the footer, the signup line
and the admin read, through the API. A document added there gets its row and its place in the admin after the next
`migrate`; one taken out loses its page, and its versions and who agreed to them stay.

**Writing and publishing.** Each document has numbered versions. A version is a draft until it is published, and can't
change after, so what somebody agreed to stays what they read. Start a draft (from a copy of the last published version,
if there is one), write its text in the editor for each language, or paste Markdown into the box under it, then publish.
An optional "in force from" date publishes a version ahead of when it applies. Writing them takes the
`documents:manage:legal` permission; staff can read every version. Until a version is published, a document's page says
it has not been added yet rather than failing.
{%- if extra_languages %}
A visitor whose language has no text sees the English one, with a note saying so.
{%- endif %}

Every published version can be downloaded from its page, as Markdown or plain text. Images go in from the editor's
toolbar; each is stored once, and a daily task deletes the ones no document shows any more.

Don't list the cookies in the privacy policy: link `/docs/storage`, which lists what the site really stores (see
the next step). Have every document reviewed by someone qualified before launch.

**What a signup records.** Each new account records which version of each document was in force, in which language,
and when: the person's page in the admin lists them. Accounts created while nothing is published record nothing, since
there was nothing to agree to.
{%- else -%}
The bake was told to have no legal documents, so signup asks no one to agree to anything and there are no legal pages.
To add one later, declare it in `{{ cookiecutter.project_slug }}/apps/documents/declarations.py`, set
`LEGAL_DOCUMENTS_ENABLED = True` in `{{ cookiecutter.project_slug }}/{{ cookiecutter.project_slug }}/settings.py` and
`{{ cookiecutter.config_prefix }}__LEGAL_DOCUMENTS__ENABLED: "true"` in the `frontend` service's environment in
`docker-compose.yml`, then migrate, and write and publish it in the admin, at
`https://admin.{{ cookiecutter.domain }}/documents`.
{%- endif %}

## 8. Cookies and consent

What the site stores in a browser is listed at `/docs/storage`, which the footer links. Without Google Analytics, all
of it is needed for signing in or remembers a choice the visitor made, so there is no banner. With it, visitors are
asked first.

- To count visits, set `{{ cookiecutter.config_prefix }}__ANALYTICS__TOOL` and `{{ cookiecutter.config_prefix }}__ANALYTICS__SITE`, and
  `{{ cookiecutter.config_prefix }}__ANALYTICS__HOST` if you host the tool yourself.
- Name the tool, and Sentry if you use it, in your privacy policy, and check what your country asks for.
- With Google, turn off "Page changes based on browser history events" in the stream's enhanced measurement.

The e2e suite fails on a cookie or storage key the page leaves out. [Cookies, analytics and
consent](docs/cookies.md) says how it works, and what to do before adding anything else that needs consent.
{%- if extra_languages %}

## 9. Translations

Every string is authored in English. Fill in the catalogs generation scaffolded for
{{ extra_languages | join(', ') }}: the backend's `locale/<language>/LC_MESSAGES/django.po`, the web app's
`locales/<language>/*.json`{% if cookiecutter.include_mobile %}, the mobile app's `lib/locales/<language>.json`{% endif %} and any legal
document translations. [Languages](docs/languages.md) has the commands.
{%- endif %}
{%- if cookiecutter.include_mobile %}

## 10. The mobile app

`{{ cookiecutter.project_slug }}-frontend/apps/mobile` runs outside the compose stack, pointed at the backend by
`EXPO_PUBLIC_API_ORIGIN` and `EXPO_PUBLIC_AUTH_ORIGIN`{% if cookiecutter.legal_documents != "excluded" %}; its signup screens link to the web app's legal pages, on the
auth origin's parent domain{% endif %}. [The mobile app](docs/mobile.md) covers running it on a simulator or device{% if cookiecutter.social_login != "excluded" %} and the native
Google and Apple sign-in credentials it needs{% endif %}.

For push, create an APNs key (Apple Developer, Keys) and a Firebase project with a service account, and set
`{{ cookiecutter.config_prefix }}__PUSH__*` as `.env.example` describes. Without them the app runs and the
inbox works; nothing is pushed.

Emailed password-reset{% if cookiecutter.invitations != "excluded" %}, email-confirmation and invitation{% else %} and email-confirmation{% endif %} links point at the website, and open in the app
instead when it's installed. Set `{{ cookiecutter.config_prefix }}__APP_LINKS__APPLE_TEAM_ID` and
`{{ cookiecutter.config_prefix }}__APP_LINKS__ANDROID_CERT_SHA256` (each signing certificate's SHA-256, comma-separated:
Play's app signing key from Play Console, Setup, App signing, and your upload key) in `.env`, so the website serves the
files iOS and Android check, and in the environment that builds the app, so the build claims the links. Each unset
leaves its platform's links on the website. The same two settings let the app use the website's passkeys: without the
team ID iOS offers none, and without the certificates the backend refuses an Android passkey, so passkeys stay on the
website for that platform.

`bin/{{ cookiecutter.repo_slug }} publish ios` and `... publish android` build, sign and upload a release, to TestFlight and
to the Play track, with no build service (`@isikk/core`'s `isikk-release`). Once per app:

- Fill in `{{ cookiecutter.project_slug }}-frontend/apps/mobile/release.config.json`: the Apple team ID, the App Store Connect app's
  ID and its App Store provisioning profile's name. `android.permissions` is every permission the bundle may ask for;
  a library that adds one fails the release until it's listed there or removed.
- Store the secrets in the Keychain, as generic passwords named `{{ cookiecutter.repo_slug }}-release.<item>`, or in the
  environment as `{{ cookiecutter.repo_slug | upper | replace("-", "_") }}_RELEASE_<ITEM>`: `asc-api-key` (an App Store
  Connect API key as JSON: `issuer_id`, `key_id`, `private_key`), `ios-dist-key` and `ios-dist-cert` (the distribution
  key and certificate, PEM), `play-service-account` (its JSON key), `android-upload-keystore` (base64),
  `android-upload-password` and `android-upload-alias`.
- Raise `ios.buildNumber` and `android.versionCode` in `app.config.ts` for every upload.
- Raise the release itself with `{{ cookiecutter.repo_slug }} version X.Y.Z`: it writes the backend's `__version__` and
  every `package.json`, which the app and its store listing read, and pre-commit refuses a commit where they differ.
  It also makes what is noted under Unreleased in [CHANGELOG.md](CHANGELOG.md) (for developers) and in
  `{{ cookiecutter.project_slug }}/RELEASE_NOTES/` (for the people using it, shown as What's new and sent to the stores)
  that release, dated that day, and refuses while either says nothing new.
- Each upload sends that version's release notes, in every language under `RELEASE_NOTES/`, as Google Play's release
  notes and TestFlight's "What to Test". English maps to en-US; map other languages in `release.config.json`'s
  `notes.locales`, e.g. `{ "en": "en-US", "de": "de-DE" }`.

`--until build` stops at a signed, checked `.ipa` or `.aab` and sends nothing; `--dry-run` checks the configuration
and credentials and builds nothing.
{%- if cookiecutter.billing != "excluded" %}

### Subscriptions

The app sells subscriptions through the App Store and Google Play, by way of RevenueCat; what a purchase opens is
always a feature the backend grants, so the store can be swapped without touching what it opens. Once per app:

- In RevenueCat, add both stores' apps and their products, and an entitlement per thing sold. Put the public SDK keys
  in `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
- Add a webhook to `https://api.{{ cookiecutter.domain }}/v0/inbound/revenuecat/` with an authorization header,
  and put the same value in `{{ cookiecutter.config_prefix }}__BILLING__REVENUECAT__WEBHOOK_SECRETS`.
- Map each entitlement to the feature it grants in `{{ cookiecutter.config_prefix }}__BILLING__ENTITLEMENTS` and,
  the same pairs, `EXPO_PUBLIC_BILLING_ENTITLEMENTS`; declare those features with `declare_feature` in
  `apps/features/declarations.py`.
- Turn it on with `{{ cookiecutter.config_prefix }}__BILLING__ENABLED` and `EXPO_PUBLIC_BILLING_ENABLED`.
- Grant `billing:view:store_event`, and `billing:retry:store_event` to whoever may retry, to the staff who look after
  purchases: the admin's Store events shows what arrived and what failed.
- Try purchases with RevenueCat's Test Store key in a Debug build only: a Release build with that key crashes on
  purpose. After a test purchase made to fail, the SDK can hold it as in progress until the app restarts.

Asking to delete an account warns while a store plan still renews, since deleting it cancels nothing in the store.
{%- endif %}
{%- endif %}
