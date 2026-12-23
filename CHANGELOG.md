# Changelog

What changes in the template from release to release, for whoever keeps a project generated from it. The format is
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Below 1.0.0, a minor release (0.2.0) may ask something of
a project taking it, listed under its **Upgrading**; a patch release (0.1.1) never does.

A generated project's `.template-version` says which release it came from. Note each change under Unreleased as it
lands.

## [Unreleased]

### Changed

- isik 0.78.0.

### Fixed

- An account is deleted after the days staff set in Settings. The page showed their number, but the deletion kept to
  `ACCOUNTS__DELETION_AFTER_DAYS`.

## [0.1.0] - 2026-12-23

The first versioned release: everything the README describes, with what is new since the last unversioned commit
(`90434a5`) listed here. Earlier changes are in the git history.

### Added

- Offered languages: every catalog ships, and `LANGUAGES__OFFERED` names the ones people see and pick, on the web, in
  the app and in what the server speaks. Empty offers all; `site` hands the choice to staff in Settings.
- The mobile app's session lifetime, `ACCOUNTS__APP_SESSION_DAYS`: how long it stays signed in without being used,
  90 days unless the bake's `app_session_days` says otherwise. Using the app renews it, `0` keeps it signed in until
  they sign out, and `site` hands it to staff. Browser sessions are unchanged.
- Confirming a sensitive act, deleting the account included, with Apple's own sheet on an iPhone, for somebody who
  has Apple linked. Google is not offered there: its free library cannot carry the server's nonce.
- `GET /v0/languages/`, for anybody: the offered languages and the default.
- `.template-version` in every generated project, and this changelog.

### Changed

- The app's sessions last 90 days unused, where they lasted Django's two weeks.
- The two-factor badge of a factor that is not set up reads "OFF".

### Fixed

- Sign in with Apple in the mobile app was always refused by the backend, which wanted a client id Apple's sheet does
  not give. Fixed on the server, so apps already installed work too.
- `scripts/pre-commit/openapi_check.sh` no longer fails in a project whose only sign-in is through providers.
- The admin's notification bell no longer logs a CORS error on every page.

### Upgrading

- Run `migrate`: `users.0004` adds two columns to the site settings.
- To keep the app's old two weeks, set `ACCOUNTS__APP_SESSION_DAYS=14`.
- `LANGUAGES__OFFERED` must include the default language; a code with no catalog stops the start.
- Migrations released from here on are never rewritten: later releases add to them.
