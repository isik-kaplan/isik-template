# Changelog

What changes in the template from release to release, for whoever keeps a project generated from it. The format is
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Below 1.0.0, a minor release (0.2.0) may ask something of
a project taking it, listed under its **Upgrading**; a patch release (0.1.1) never does.

A generated project's `.template-version` says which release it came from. Note each change under Unreleased as it
lands.

## [Unreleased]

## [0.19.2] - 2027-01-01

### Fixed

- A new project stays below isik 0.93, which needs migrations the template doesn't have yet. Without this, a project
  made since isik 0.93.0 came out was missing migrations and failed to check whether an image is public.

## [0.19.1] - 2027-01-01

### Fixed

- Background tasks still waiting are no longer lost when a deploy replaces RabbitMQ's container: they are kept on a
  volume of their own, `broker_data`. Tasks waiting during the deploy that brings this release are lost one last time.
  Changing RabbitMQ's password in `.env` now takes one more command: see `docs/background-jobs.md`.
- Containers leave no unnamed Docker volumes behind when they are replaced. Older ones stay until you remove them;
  `docker volume ls -f dangling=true` lists what nothing uses.

## [0.19.0] - 2027-01-01

### Added

- Branches and splashes of watercolor behind the pages of the profile and the admin, each page its own. The brush in the
  top bar and **Settings** in the profile turn them off, keep them to one season, or add brush strokes and a corner wash.
  `apps/web/src/config/paintings.ts` turns them off for the whole project.
- `PaintedTree`, a whole tree in watercolor, painted in the browser from a seed.

### Changed

- The profile, the admin and the legal pages look like paper: a faint grain, cream bars and table heads, and darker grey
  text. A project's own colours in `packages/brand/theme.json` still win.
- The 404 page has a tree that depends on the address, and a **Go back** button beside **Back home**.

### Upgrading

- The profile and the admin look different after this release. To leave the branches and splashes out, set `on: false` in
  `apps/web/src/config/paintings.ts`. To have the old colors back, name `sidebar`, `card`, `background` and `muted` in
  `packages/brand/theme.json`; the grain itself is two background images in `apps/web/src/app/globals.css`.
- If you translate the website, translate the new texts: `paintings…`, `storagePurposePaintings`, and `hint` and `goBack`
  in `notFound.json`.

## [0.18.0] - 2026-12-31

### Security

- Whoever signs up through an invitation for one address confirms it with a mailed code, typed where they signed up, on
  the website and in the app. The mail used to hold a link: somebody the invitation was passed on to could sign up with
  the invited address, and its owner, expecting an invitation, would open the link and let them in.

### Added

- An invitation's mail, the page its link opens and the code's mail list what the person will arrive with: staff or
  superuser access, groups and permissions. The API gives them as `grants_groups` and `grants_permissions`.
- Signing up through an invitation for one address says whose invitation it is, and the address is filled in and fixed.

### Changed

- Finishing a signup begun at a provider leads to **Confirm your email** when the address is still to be confirmed,
  not to the login page.

### Fixed

- Somebody whose provider lists the invited address behind another one was refused when finishing their signup, with no
  way to change it.
- The app's property tests missed their coverage on the last day of every month, when the calendar has no day still to
  come.

### Upgrading

- Release the app along with the backend. An older app can't take the code: whoever signs up there through an invitation
  gets a new one by logging in on the website.
- If you translate the website or the app, translate the new texts: `addressCode…` and `invitation…`.

## [0.17.1] - 2026-12-30

### Security

- An invitation for one address could be used by whoever held its link and signed up through a provider that lists
  addresses nobody confirmed, as GitHub does: another, confirmed address of theirs let them in with all it grants. Only
  the invited address is kept now, and it is confirmed by mail unless the provider has confirmed it.

## [0.17.0] - 2026-12-30

### Added

- A cookie card, opened from **Cookie choices** in the footer. It opens by itself only where Google Analytics asks for
  consent, in place of the banner. `COOKIE_CARD_PLACE` in `apps/web/src/config/cookieCard.ts` says where it lies.
- `packages/brand/theme.json` takes a project's own colours, as a shadcn theme does, for the website, the profile, the
  admin and the app.
- A day picker, for one day or a range, which marks the days that have something. Notifications and the activity log
  have it, in the app too.
- Notifications are narrowed by topic, with how many there are of each, and one that leads somewhere has a link there,
  on the website and in the app. The API says each one's `topic` and takes several at once.
- The API says how many notifications and activity rows there are of each sort (`counts/`), and on which days (`days/`).
- A personal access token can last to a day the person picks, on the website and in the app. The form says how long
  their limit is.
- A secret shown once stands in a box that copies at a click, hidden until **Show** is pressed, on the website and in
  the app.

### Changed

- What's new draws its releases along a line, on the website and in the app. In the app the square of the version the
  phone runs is filled, and a newer one comes with a button to the store: on an iPhone once `release.config.json` has its
  `appStoreId`.
- A new phone number is listed as unverified until its code comes back, across a reload too, with **Send a new code**
  and **Remove**. The API lists it with `pending: true`.
- A place in the profile or the admin with nothing in it yet shows a tree, as lists did already.
- The cookies page has a group for each purpose, with one tick for all of it, and changes nothing until **Save**. It has
  **Allow all**, **Disallow all** and **Reset** too.
- Notifications and the activity log are a card for each day on the website, where the log says what each value was and
  became. In the app what is new, or else the newest day, stands in full under a heading in a line, and the days before
  it are a line for each row, the older ones folded.
- Days a list is narrowed to are days in the reader's own time zone.
- New tokens say whose they are and what sort: `acme_pat_v1_...`, and `oat`, `ort` and `ocs` for an application's.
  `TOKENS__PREFIX` sets the first part. Tokens made before keep working.
- Deleting a personal access token asks first, and then for a proof of who is deleting it, on the website and in the app.
- Every other button that removes something for good asks first too: passkeys, email addresses, connections, applications
  and their access, and sessions, on the website and in the app, and invitations, join links, webhook endpoints, staff
  tokens, groups, labels, email domain lists and drafts in the admin.
- The profile and the admin have no green of their own any more: they are neutral until the project names a colour.

### Fixed

- An act that asks for a proof of who is acting goes on by itself afterwards everywhere: adding a number, an address or
  a passkey, connecting or disconnecting a provider, requiring two-factor sign-in and turning off an authenticator app
  had to be done again, and in the app everything had to, with what was typed gone.
- **Cancel** on the proof page goes back to where the person was. It ran the act again, which asked for the proof again.
- Without a text message provider, in development, the pages that wait for a texted code say that no text went out and
  that the code is in the backend's log, instead of that it was sent.
- A project generated without personal access tokens no longer gets two browser tests that need one.
- The app's phone tests try a flow again when Maestro hangs while reading an iPhone's screen.

### Upgrading

- To keep the green, put `"primary": "#036307"` and `"primary-foreground": "#ffffff"` under `light` in
  `packages/brand/theme.json`, and the same under `dark`.
- Whoever answered the analytics banner is asked once more, since the question now says more.
- Code of your own that sends a request the auth API asks a proof for (`createAuthApi`), or `changeSetting`, must do so
  from `useResumableAct` or `useResumableForm`; it throws otherwise, as the main API's client does for the rest already. In the app, `lib/drafts.ts` and the
  `/prove` screen are gone: a refused request is sent again by itself.
- The app has a new native library, `expo-clipboard`: run `npm install`, and make a new build.
- A script or secret scanner that looks for tokens starting with `pat_` should look for `_pat_v1_` too.
- A page of your own that uses `AnalyticsChoice` or `StorageAllowed` takes `CookieCard` or `StorageChoices` instead.
- A form of your own built on `RecordForm` gives it a `deleteTitle` and a `deleteHint`, what it asks before deleting.

## [0.16.1] - 2026-12-29

### Fixed

- The app says where to manage a plan bought in another store. 0.16.0 dropped those three sentences from each new
  project, whose type check then failed.
- The backend's mutation check runs again: its list of exemptions still named code that 0.16.0 changed.

## [0.16.0] - 2026-12-29

### Added

- Notices of a subscription starting, changing to another plan and being cancelled, each with the day it runs to, and of
  a free trial becoming a paid plan, being cancelled or ending. Staff may change what each starts as, in the admin.
- A notice of each renewal, off until somebody turns it on.
- Mail gives times in the person's own time zone, and names it: security notices, trials and subscriptions. The website
  and the app say which zone their device is in, and the account keeps the last one, in `User.time_zone`.
- A subscription says which store sold it (`store`, in `/v0/subscriptions/` too), filled in for the ones there already
  from the store events kept. In the app, a plan bought in another store says where to manage it, instead of opening
  this phone's own.
- `BILLING__PRODUCTS` gives a product its features when the store ties it to no entitlement, so a slip in the store's
  setup doesn't leave somebody who paid with nothing.

### Changed

- `isik` 0.90.0, which keeps the store on a subscription and handles store events that come late or incomplete.

### Fixed

- `down` on the project's command line, and `e2e/reset.sh`, no longer leave a volume without a name behind each time.
- Two people whose purchases the store named without a reference shared one subscription, so the second one's purchase
  went to the first. Each now has their own.
- A store event that doesn't say when it happened is handled, from when it came, instead of failing. A start or a renewal
  that arrives after its period and the leeway are over no longer shows a plan as renewing.
- A changed password, email address, second factor or sign-in provider reaches the person's inbox, as the notification
  settings say it does, and its mail is in the language they chose. Only the mail came, in the language of the request.

### Upgrading

- Run `migrate`: it adds one column to the accounts, one to the subscriptions and one to the scheduled tasks' states. The
  last needs Postgres 15 or newer, which the project's own image is.
- A `StoreBackend` of your own names the store in the `BillingEvent` it makes (`store=`); `Purchase` no longer takes one.
  It may say what a renewal was with `Purchase(step=...)`, without which nobody is told of one.
- Subscriptions the store named without a reference, all kept as one row with an empty `reference`, stay as they are and
  are never matched again. The next event of each person makes a row of their own.
- Your privacy policy may need to say that the account keeps the time zone. Data exports include it, and anonymizing an
  account clears it.

## [0.15.2] - 2026-12-29

### Fixed

- The website's mutation run in CI failed on a slow runner: a mutant that ran out of time counted as one no test caught,
  and stayed so in every later run. It has a minute more than its tests need, and one that timed out is tried again.

## [0.15.1] - 2026-12-29

### Security

- HTML mails show text from outside as text. A browser's name in a security notice, the name of whoever sent an
  invitation, and a username or an address could put links and markup of their own into the mail. If you have mail
  templates of your own, take `{% autoescape off %}` out of the `.html` ones; the `.txt` ones need it.

## [0.15.0] - 2026-12-29

### Added

- The app's notifications go back further than the first page: **Show older** at the end of the list, without internet too.

### Changed

- What an authenticator app and the recovery codes are worked out from is stored enciphered with `CREDENTIAL_KEY`. See
  `docs/two-factor.md`.
- The website remembers the reader's time zone in a cookie, `time_zone`, so that the server can write times in it. It is
  on the cookies page, where it can be unticked.
- `isik` 0.88.1, which says by itself that an account's history can be asked for several parts at once.

### Fixed

- Times on the profile and in the admin are in the reader's own time zone. The admin's were in UTC without saying so, and
  the profile's could change under the reader while the page loaded. Scheduled tasks stay in UTC, as they run by it.

### Upgrading

- Set `CREDENTIAL_KEY` where two-factor is on. Without it two-factor works as before, with its secrets in the clear, and
  `check --deploy` now warns of it (`users.W103`), which fails a deploy run with `--fail-level WARNING`.
- The next `migrate` enciphers the secrets already stored. Keep a copy of the key beside your backups: once it is lost,
  nobody can sign in with their app or recovery codes until their two-factor is reset. Going back to an earlier
  release has the same effect. Backups made before still hold the secrets in the clear.
- `fieldsFor` and `HistoryTable` no longer take a language, `standingOf` returns a sentence and its moment, and
  `deletionDay` is `deletionMoment`: change your own admin pages that call them.

## [0.14.1] - 2026-12-29

### Added

- The groups in the profile's and the admin's menu fold on their title, and stay as they were left. The title of a folded
  group is lit while the page is in it.

### Changed

- Checkboxes and radio buttons have a look of their own, square with a green square inside, set once in `globals.css` for
  every one of them; the app's one checkbox matches.
- The legal pages and the cookies page wear the profile's and the admin's look, with less space around the text and a
  green background on the page being read.

### Fixed

- The menu stays collapsed to its icons after a reload, as it was left: the server never found the cookie saying so.
- The iOS walkthrough's broker no longer starts plugins, one of which now and then found its port taken.

## [0.14.0] - 2026-12-29

### Added

- An activity log, `/profile/activity` on the website and a screen in the app: everything that happened to somebody's
  account, by day, with whether support did it. Beside changes to the account itself it has email addresses, two-factor
  methods, Google and Apple connections, sign-ins and ended sessions, and what the project's features add: tokens,
  applications, support sessions. It narrows by type, and on the website by date. See `docs/activity-log.md`.
- The bell opens the latest notifications in a panel, from any page, with a link to all of them.
- Notifications can be narrowed to some types, on the website and in the app: `?kind=` on the inbox, repeated.
- `?part=` on an account's history takes several values, and `happened_from` and `happened_until` take days.

### Changed

- The website's notifications are grouped by day, each with an icon, and a dot that marks it read.
- The profile's menu has an **Activity** group, with Notifications and the Activity log.
- The account history left the profile's Details page for the activity log. In the app it is still opened from there.
- `isik` 0.87.1.

### Fixed

- The notifications page no longer gives an error the browser had to recover from when the reader's time zone isn't the
  server's.

### Upgrading

- Migration `users/0014_activity` adds the tables the log is kept in. Email addresses, two-factor methods, connections and
  sessions are recorded from the day it runs; nothing older is filled in. No IP address or secret is recorded.
- With `isik` 0.87.1, erasing an account also erases the history of what it had deleted before.
- Rows of an account's history now come from several tables. A client of `/v0/users/{id}/history/` tells them apart by
  `part`, `event_id` is unique only within one, and the account's own fields, `id` among them, are null on the others:
  `subject_id` says whose each row is. `?part=user` gives what it gave before.
- `AccountHistory` is now `ActivityLog`, and `historyActionLabels` is `activityTitle` in `lib/activity.ts`. A kind of
  your own shows a bell until it has an icon in `NotificationRow.tsx`.

## [0.13.0] - 2026-12-28

### Added

- The website's notifications come in pages of 25, and can be narrowed to the unread. "Mark all read" is offered while
  any page has an unread one.

### Changed

- What a person is told, and this browser's notifications, moved from the profile's Notifications page to a page of
  their own, `/profile/notification-settings`, as in the app. Notifications is now the inbox alone, and first in the
  profile's menu.
- `isik` 0.87.0, whose narrowings of a notification's kinds have a table of this project's own, `KindNarrowing`. Nothing
  uses it yet.

### Fixed

- Opening a version of a legal document in the admin no longer answers with an error the browser had to recover from.
- The website's public pages have square corners too, as the admin and the profile do; the legal documents' page and its
  bar were still round. For round corners there, set `--radius` under `:root` in `apps/web/src/app/globals.css`.

### Upgrading

- `isik` 0.87.0 needs `KindNarrowing`, its `KIND_NARROWING_MODEL` setting and migration `0010_kind_narrowing`. A project on
  an older release that takes `isik` 0.87.0 without them has a migration to make.
- `useNotifications` is now `useInbox` and `useNotificationSettings`, and the choices left `NotificationsList` for
  `NotificationSettings`. A page of your own that used them imports the one it needs.

## [0.12.0] - 2026-12-28

### Added

- Webhooks have versions. An endpoint keeps the version it was made on, and its owner moves it on, or back, when their
  code is ready. A project says what a version changes as it needs one; until there is a second, nothing shows. See
  `docs/webhooks.md`.
- `docs/frontend.md`: what the web app's pages are made of, with an example of each piece, and how to bring an older page
  over. `pagesAreComposed.test.ts` refuses a page that builds its own table, and a component that asks the API itself.

### Changed

- The admin's pages are declared rather than written out. A resource says once what a kind of row is, and `listPage`,
  `detailPage` and `newPage` make its pages from the filters, fields and actions named for them. `act` makes a button,
  `bulkActs` the same for several rows, and `useRecord` with `RecordForm` a form. A field, filter or sort the API doesn't
  have is a type error.
- The screens people use, on the website and in the app, are split in two: a hook in `lib/` with the logic, and a
  component with only the look.
- `isik` 0.86.0 and `@isikk/core` 0.37.0. Reports of undelivered mail are read by `isik`, and the API's schema names the
  fields each list sorts by.
- A website test that draws a list whose rows React can't tell apart now fails.
- Small differences to see: a confirmation closes as soon as the act succeeds; a refusal says the server's own reason in
  more places; pausing a scheduled task no longer holds its other buttons; staff see an endpoint's webhook version.

### Fixed

- A bulk action that was refused keeps the rows picked.
- Deleting an account, resetting a second factor, impersonating and exporting data can be tried again after a lost
  connection, without reading the page again.
- Of two actions waiting for a proof, neither is lost.
- Two files of one name, uploaded one after the other, are both kept.
- CI tries again when Maestro, which drives the phone app's tests, fails to download.

### Upgrading

- `BOUNCE_ADAPTERS` is gone, with `apps/notifications/mail_reports.py` and `inbound_sources.py`. An adapter of your own
  extends `isik`'s `MailReports`, sets `reported=True` on what it reports, and is named by its dotted path in
  `<PREFIX>__EMAIL__BOUNCE_ADAPTER`. `stalwart` still works.
- Run `migrate`: webhook endpoints and deliveries get a version. Endpoints there already stay on the first.
- `useBulkAct` is gone: declare the actions with `bulkActs`, as `docs/bulk-actions.md` shows.
- Pages of your own go on working as they are. If `pagesAreComposed.test.ts` names one, bring it over, or add it to the
  list in the test.

## [0.11.0] - 2026-12-28

### Changed

- An address says what it is for, never which provider is behind it. Reports of undelivered mail come to
  `/v0/inbound/email/`, and purchases to `/v0/inbound/purchases/`. A test holds every route to it.
- The provider behind each is an adapter, picked by `<PREFIX>__EMAIL__BOUNCE_ADAPTER` (`stalwart`) and
  `<PREFIX>__BILLING__BACKEND` (`revenuecat`). Another one is a class and a name in `settings.py`: a `MailReports`, or
  a `StoreBackend`, which now holds all that is RevenueCat's own. See `docs/bounced-email.md` and `docs/billing.md`.

### Fixed

- A report from a mail provider added by the project counts against an address only when it is about an email the
  project sent, as Stalwart's already did.

### Upgrading

- Rename `<PREFIX>__EMAIL__STALWART_WEBHOOK_KEY` to `<PREFIX>__EMAIL__BOUNCE_WEBHOOK_KEY`, and
  `<PREFIX>__BILLING__REVENUECAT__WEBHOOK_SECRETS` to `<PREFIX>__BILLING__WEBHOOK_SECRETS`. Under the old names they
  are not read, and every webhook is refused.
- As you deploy, point Stalwart's webhook at `/v0/inbound/email/` and RevenueCat's at `/v0/inbound/purchases/`. The old
  addresses are gone. RevenueCat tries a refused event again only a few times, so send again from its dashboard any
  that failed meanwhile.
- A billing backend of your own now extends `StoreBackend` and is named in `BILLING_BACKENDS`. A mail source of your own
  becomes a `MailReports` named in `BOUNCE_ADAPTERS`.
- `StoreEventType` is `RevenueCatEventType` in `apps/billing/revenuecat.py`, and `apps.billing.people.about()` is the
  backend's.

## [0.10.1] - 2026-12-27

### Fixed

- `isik`'s own scheduled tasks no longer add a run to the task history each time they find nothing to do, one of them
  every ten seconds. The fix is in `isik` 0.85.0, which also gives each run's `partition` in the API.

## [0.10.0] - 2026-12-27

### Added

- Temporary email addresses can be refused, at signup and when somebody changes theirs. Staff list the domains under
  **Email domains** in the admin: typed in, from a file, or from a link read every day, with lists that always allow
  beside them. No list ships. Off by default: the `refuse_temporary_emails` answer,
  `<PREFIX>__ACCOUNTS__REFUSE_TEMPORARY_EMAILS`, or a site setting under `site`.
- Email that comes back is noticed. Notices stop going to an address that doesn't exist at once, and to one refused
  without a clear reason after three emails (`<PREFIX>__EMAIL__UNCLEAR_BOUNCES`, or a site setting under `site`, the
  default). The person is asked to change it or say it is right, on the website and in the app; staff see it in the
  list of people, on the person's page and as a filter, and can have it tried again. Refusals while sending are seen
  as they are; a Stalwart server can report later ones to `/v0/inbound/stalwart/`
  (`<PREFIX>__EMAIL__STALWART_WEBHOOK_KEY`).
- A history of what ran in the background: who or what started each task, from where, with what and what came of it. The
  admin's **Task runs** shows it with live progress, stopping, running again and downloading; **Tasks** says what is kept,
  and starts those that may be started by hand. New permissions: `tasks:view:task_run` and `tasks:manage:task`.
- People can be exported as a spreadsheet from the People page: everybody the filters find, with the columns picked there
  and related data in one column or numbered ones. Only whoever made a file can download it, it is deleted after 7 days
  unless they pick otherwise, and who exported people is kept for good. The `people_export` answer,
  `<PREFIX>__PEOPLE_EXPORT__ENABLED`, or a site setting under `site`. Nobody but superusers may until given
  `users:export:people`.
- A refused request says which permission it wanted, by name and in words, to staff and to whoever holds one already;
  the website shows it. Refusals no permission lifts have codes of their own: `switched_off`, `staff_only`,
  `superusers_only` and `may_not_grant`. The API's document lists each operation's permissions.
- `Unfold`, a button whose form opens in place below its heading or row.

### Changed

- No form opens in a window any more. Giving a feature, forcing a setting, uploading an attachment, starting a draft,
  importing Markdown and rescheduling a task unfold in place, and a scheduled task's name leads to its own page. Windows
  only confirm, or search for something to pick; a test holds new ones to it.
- An account mail the server refuses for good is no longer sent again five times.
- Nobody is deleted for not using their account when mail to them comes back.

### Upgrading

- Raise `isik` to 0.83.0.
- Run the migrations.
- Describe your own tasks in `apps/tasks/declared.py`, naming their secret arguments. Until you do, their runs are
  recorded with the input hidden. Return `NOTHING_DONE` from a scheduled one that found nothing to do, or each of its runs
  is kept.
- `isik.django.apps.inbound` is now installed in every project, with a table for the events it takes and the scheduled
  task `isik.inbound.work`. If you left billing out and added inbound webhooks of your own, keep your event model and
  leave out `apps/notifications/models/inbound_event.py` and its migration.
- `MayManageGroups` and `MayManageLabels` are gone: `ReadsEveryAccount` reads both, `MayChangeGroups` changes groups and
  `MayManageUsers` labels. Give your own permission checks a `required` or a `code`, as `test_refusals.py` asks;
  subclass `HoldersOnly` for one that takes a single permission.
- If you translated the web app, add its new keys: `missing*`, `emailRefused*`, `emailDomains*`, `peopleEmail*`,
  `peopleRefusedFilter`, `peopleExport*`, `taskRuns*`, `tasks*`, `adminTask*`, `adminEmailDomains`, `settingsBounces*`,
  `settingsPeopleExport*`, `settingsTemporary*` and `settingsUnclearBounces*`. In the app: `homeEmail*`.

## [0.9.0] - 2026-12-26

### Added

- A person's admin page says whether their address is confirmed, and shows their phone number and whether it is
  confirmed, their username, language, when they joined, last signed in and last used the account, and how their age
  check stands. The list of people has a column for the phone number and finds people by it, where accounts have one.
- "Agreed to" on a person's admin page links each document at the version they agreed to.

### Changed

- An admin list with more than five filters shows its first three; the rest unfold beneath "More filters", and those
  that narrow the list while folded away show as tags that take them off.
- An admin page's buttons wrap on a narrow screen instead of running off it.
- An account's history shows a changed language as what it was and became, and a changed phone number too.
- CI's longest mutation jobs are split by what the code is for, so a run ends sooner: the mobile app's `lib` into
  `sign_in`, `sign_up`, `account` and `lib`, and the backend's `users` into `users_sign_in` and `users`.

### Fixed

- An announcement whose audience holds a value a yes-or-no filter can't read, or a blank search, is refused. It went to
  everybody. The web app never sent one; the API and `announce()` could.

### Upgrading

- If you translated the web app, add the new `filters*`, `filterTold*`, `filterRemove` and `people*` keys, and
  `profileHistoryFieldPhoneConfirmed`; `peopleTermsAcceptance` now takes a day in `when`, no longer a full time.
- If your repository requires CI's jobs by name before a merge, add `mobile mutation (sign_in)`, `mobile mutation (sign_up)`,
  `mobile mutation (account)` and `backend mutation (users_sign_in)`.

## [0.8.0] - 2026-12-26

### Changed

- "Before you go on" has a box to tick for each legal document, and goes on only once all are ticked. The ways out are
  one line below. The mobile app's does the same.
- The mobile app's buttons, fields and photos have square corners, as the website's do, and a button that can't be
  pressed is dimmed. `theme/radii.ts` rounds them again.
- CI's mutation check of the backend runs one mutant per core instead of one at a time, each with a database and an
  upload bucket of its own.

### Upgrading

- If you translated the agreement screen, add `agreementTick` ("I agree to the {{title}}") and `agreementContinue`, drop
  `agreementAgree`, and shorten `agreementRead`: the document's title is no longer in it. The mobile app has the same keys.
- If you want round corners in the mobile app back, set `sm` in `theme/radii.ts` to 8.

## [0.7.0] - 2026-12-26

### Added

- A text such as `ORD-1042` becomes a reference by itself, typed or pasted, for a kind that declares `typed`. Nothing does
  until you declare it. See `docs/references.md`.
- The list a mention opens draws the filters of a kind's viewset, by mouse or by Alt+Down, the arrow keys and Enter.
- Labels on accounts, made by staff in the admin under Labels: a name, a reason and a slug. They change nothing about an
  account. Once there is one, the list of people can be narrowed by label. See `docs/admin.md`.
- Announcements: staff write something once in the admin, choose who gets it with the filters of the list of people, see
  how many that is, and send it to the inbox, by email or as a push. Marketing goes only to people who asked for it, and
  reaching people who turned announcements off takes a permission of its own. Code does the same with `announce()` and
  `tell_once()`. See `docs/notifications.md`.
- The list of people also narrows by group, language, two-factor, confirmed address, and the days somebody joined or last
  used it. `filtersFor().date()` gives any list a filter on a day.
- Working offline, off until you turn it on with the new bake answer `offline`, the environment or the site settings.
  People's inbox and profile open without internet, and what they change there is sent later. In the admin, changes of
  labels and of legal drafts wait too. The mobile app does the same. Your own models can join. See `docs/offline.md`.
- `filtersFor().many()` gives any list a filter on several values, any or all of them, with one, or with none.

### Changed

- Putting labels on somebody no longer asks for a fresh proof of who is acting; changing what they may do still does.

### Fixed

- The list a mention opens scrolls along with the arrow keys.
- CI's mutation check of the app starts from what the last run settled, as the website's does, instead of from nothing.
- The website's no longer keeps an old verdict after a change to translations, test helpers, the shared packages or one
  row of a test's table.

### Upgrading

- Raise `isik` to 0.82.0 and `@isikk/core` to 0.36.0.
- Take the new migrations in `users`, `notifications` and, with working offline, `offline`, and run `migrate`.
- Working offline adds `expo-sqlite` to the mobile app, which is native code: make a new development build, and a new store
  version.
- Every filter of a reference kind's viewset now shows in the list a mention opens. Look over the ones you have.
- Give `notifications:send:one_off_notice` to whoever should write announcements. Superusers may already.

## [0.6.0] - 2026-12-25

### Added

- `GET /v0/store-events/types/` lists the types of event a store may send with a readable name each, and an event
  carries its own as `event_type_label`.
- Cookies and Storage has a checkbox on each row. The theme, the sidebar, notifications and Google Analytics can be
  unticked, which deletes what is stored and stops storing it; what the site needs is ticked for good.
- A legal page's bar opens a list of what is on the page, names the part being read, and stays in view.

### Changed

- The legal pages and Cookies and Storage are a sheet of paper on the canvas, their title at the top, with the other
  documents linked in the bar rather than in tabs. A text that opens with the document's own title shows it once.
- The admin names a document's languages in full, "English" rather than "en": in the list of versions, on a document's
  page and in what a person agreed to.
- The admin's store events show a type by name, "Initial purchase" rather than `INITIAL_PURCHASE`, in the list, the
  filter and an event's title. The names live in `apps/billing/event_types.py`.

### Removed

- The legal page's version number, its "Link to this version" and its Markdown and plain-text links. Each version's
  address and the downloads themselves stay.

### Upgrading

- With colours of your own, check the sheet against what is behind it: it takes `--card`, the page behind it
  `--canvas` and the bar `--muted`, in `globals.css`.
- With items of your own in `storage.json`, choose which a visitor may turn off: those take `"choice": "keep"`, and the
  code storing them asks `mayKeep()` first. See `docs/cookies.md`. The rest show as needed.

## [0.5.0] - 2026-12-25

### Added

- Staff can change who gets a notification, on the kind's own page in the admin: always, on unless turned off, off
  unless turned on, or never, for each channel. The code says which kinds and channels allow it, with `admin_may_set`;
  security, account deletion and legal notices don't. It takes the new `notifications:manage:notice_policy` permission,
  a deploy keeps the choice, and the page shows who changed what.

### Changed

- A list of rich texts reads everything its texts name together, not text after text. isik is 0.81.0.

### Upgrading

- Take migration `notifications/0004_staff_set_notice_policies` and run `migrate`.
- A kind of your own stays as the code says until you add `admin_may_set` to it: see `docs/notifications.md`.

## [0.4.1] - 2026-12-25

### Fixed

- A text naming many legal documents reads their versions together, not one document after another, and so does the
  list of a version's texts with what each belongs to.
- A key that ends like a script's name, in an address with nothing before its `://`, no longer stays in what is sent to
  Sentry.
- The export's own test no longer fails now and then over the order of two events of the same moment.
- A project's tests now notice any change to when the nightly repair of references runs, and to what staff may do to
  it.

## [0.4.0] - 2026-12-25

### Added

- A rich text can name something else in the app. Typing `@` searches for it; the text then shows it as it is today, with
  a link. The legal documents can name each other, as the latest version, the version in force on publishing or that
  version's number; the last two freeze when the text is published. The admin says under "Named in" which texts name a
  document.
- `@referenceable` makes a model of your own something a text can name: who finds it, how it is typed, each way to show
  it, and what happens when it is named. `docs/references.md` explains it. `/v0/references/` is the search behind it.
- `repair_reference_uses` runs every night: it corrects the record of which texts name what, and runs again whatever
  failed when one did.

### Changed

- isik 0.80.0 and `@isikk/core` 0.35.0.
- Next.js 16.5 at least: 16.0.0 to 16.4.4 have known security holes. A new project already got a fixed one.
- The property tests of the web and mobile apps draw 50 cases each, not 25, so a run no longer falls short of 100%
  coverage by chance.
- `/v0/documents/` gives a document's text, and its Markdown, text and JSON downloads, with each reference as the reader
  may see it.

### Fixed

- A legal version can't be published while something on its page isn't saved. It went out without the unsaved text, and
  a published version can't be changed.
- A project without invitations reaches 100% in its backend property tests again.

### Upgrading

- Run `migrate`: `references.0001` adds the table of which texts name what.
- Run `npm install` in the frontend and check that its lock file has Next.js 16.5.0 or later.
- An editor of your own that builds on `lib/richTextExtensions.ts` gets references too. After changing the extensions,
  run `npm run richtext:schema`, as before.

## [0.3.0] - 2026-12-24

### Added

- Publishing a new version of a legal document mails every active account once: which document, what changed, a link to
  that version, and the day it is in force from when that is ahead. Accounts whose address was never confirmed get none.
- When a new version requires agreement, the website and the app ask everybody who hasn't agreed to it before they go on:
  one screen with what changed, a link to the full text and one Agree button. People can still sign out, download their
  data or delete their account without agreeing. The admin never asks. `/v0/document-agreements/` says what somebody
  still has to agree to and records the answer; no other request is refused, so older apps go on working.
- The mobile app has the applications a person registered (register, change, a new secret, switch off and on, delete) and
  lets in a device by the code it shows, while the server lets other apps sign in. Agreeing to a browser sign-in stays in
  the browser.
- While mail only goes to the console, sending a personal invitation shows its link once, to copy.
- Each attachment library has its own page in the admin, with its rules and files.

### Changed

- Form errors are read out by screen readers on the web and in the mobile app, and tied to their field on the web.
- CI runs the mobile app's mutation tests in four jobs at once, by folder, instead of one that took over an hour.

### Fixed

- The web app's property tests no longer fail on a slow machine with `Timeout calling "onTaskUpdate"` while every test
  passes: the one that opens every page now lets the test runner in between its runs.
- The property tests of the web and mobile apps try the rare cases every run. About one run in twenty drew none of some
  and failed on its coverage.
- `python -m scripts.toolbox.hunt` stops when the tests fail on the unchanged code. It left out the `richtext` folder, so
  every mutant tested through a rich text field counted as killed. CI was never affected.
- A project without social login, or without legal documents, has the mobile sign-up screen formatted as its own lint asks.
- The tests that sign in with an authenticator code no longer fail when a slow run crosses the code's half minute.

### Upgrading

- Run `migrate`. Legal versions already published are not mailed.
- "People must agree to it again" starts ticked on a new version, and until now nothing acted on it. Accounts that never
  agreed to a version in force that had it ticked are asked the next time they open the website or the app.

## [0.2.1] - 2026-12-24

### Fixed

- `scripts/template_upgrade.py` finds a release in the template's history. It looked for a git tag, and the template has
  none.
- An account made by accepting a personal invitation can be deleted. A database rule refused it, which also stopped the
  nightly clean-up of sign-ups never confirmed. Deploying runs one migration, `invitations.0002`.

### Security

- The page asking whether an application may sign somebody in shows its name, description and permissions as the server
  knows them (`GET /v0/consent-applications/<client_id>/`). It took them from its own address, so the owner of an
  approved application could send a link that showed another name.

## [0.2.0] - 2026-12-24

### Added

- People can download their own data, on by default (`DATA_EXPORT__ENABLED`: on, off or site; the bake can leave it
  out): a zip with a page to read, a JSON file for each kind of data and the files they uploaded, asked for on the web
  or in the app and kept a week. Staff holding `users:export:user` can have one prepared for somebody, and never see
  what is in it. `apps/exports/exported.py` says what is in it, field by field; `check` refuses a model about people it
  doesn't name.
- A minimum age, off by default (`ACCOUNTS__MINIMUM_AGE`: a number, 0 or site): every way of signing up asks for a birth
  date, judged by the server and never kept. Somebody too young gets no account and leaves nothing behind. People who
  already have an account are asked only from a day staff choose.
- A store age check in the mobile app, off by default (`ACCOUNTS__STORE_AGE_CHECK`, `ACCOUNTS__STORE_AGE_REGIONS`): it
  asks the App Store or Google Play for an age group where a law requires it. Only "too young" ever leaves the phone.
  Take a lawyer's advice on the age and the countries before switching either on.
- People are told when a subscription payment fails, their subscription ends or a purchase is refunded, and the day
  before a free trial becomes a paid plan, with the steps of the store they bought it in. The wording is in
  `templates/billing/`, `templates/notifications/subscription_changed/` and `templates/notifications/trial_ending/`.
- Accounts nobody uses can be deleted, off by default (`ACCOUNTS__INACTIVE__DELETE`: on, off or site): after two years
  without any use, by browser, app or token, and a warning by mail 30 days before. Using the account keeps it, a warning
  that was not delivered deletes nobody, and staff and people with a paid subscription running are left alone.
- Profile photos, on by default (`ACCOUNTS__PROFILE_PHOTO`: on, off or site; the bake can leave them out): set on the
  web and in the app, redrawn by the server so nothing hidden in the file stays, and loadable only by whoever may see
  the account. Staff managing accounts can remove one. The app asks iOS for the photo library.
- Sign in with Apple on Android: sign in, sign up and link through Apple's page in the browser. Register
  `https://auth.<domain>/v0/app/auth/provider/apple/answer` as a return URL of your Services ID.
- `docs/`: a page for each part of the project, with `docs/settings.md` generated from the settings themselves, and
  `scripts/template_upgrade.py` with `.template-answers.json` for taking a newer release of this template.
- `NeedsFeature` in the mobile app: wraps what a feature unlocks and shows a plain paywall, or a project's own, to
  whoever does not hold it. Somebody offline is told so, never asked to pay again.
- Web analytics, off by default: Plausible, Umami or Google Analytics (`ANALYTICS__TOOL`, `ANALYTICS__SITE`,
  `ANALYTICS__HOST`). Google asks for consent first. No key, query or id in an address is sent, and neither the admin
  nor support signed in as somebody is counted.
- Somebody whose account is deleted is told by mail once it is done, by the hourly sweep or by staff, one person or
  many: at the address and in the language the account had. It says so if a store subscription goes on charging.
- Store events in the admin, where billing is on: what the stores sent about purchases, about whom, and whether each was
  handled, is waiting or failed, with its error and its payload, secrets left out. Seeing them takes
  `billing:view:store_event`; retrying one that failed takes `billing:retry:store_event`, and is audited.

### Changed

- The Celery worker runs two tasks at once instead of one per CPU core, set by `WORKER__CONCURRENCY`. On a server with 8
  cores that saves about 680 MB.
- The admin's Features page is only the list. What people get without any feature is its **Everyone** row, with a page
  of its own, and a feature's grants are on that feature's page alone.
- What a feature changes is worded plainly: "Default: 1" and "Use a different value".
- Two-factor, password reset and account deletion keep what they do in a hook (`lib/use*.ts`, web and mobile) and how
  they look in the component, so a project can restyle one completely and still take its fixes.
- The password minimum is `MinimumLengthValidator`'s alone: the forms read it from allauth's `/config`, as
  `account.password_min_length`, and leave the answer to the server until they know it.
- Confirming with Apple takes only a token issued to the app itself. `OAUTH__APPLE__CLIENT_ID` must list the Services ID
  first and the bundle id after it; with one id alone, "Confirm with Apple" is not offered.
- The Cookies and Storage page says who sets each item and for how long, and which services are sent something.
- isik 0.79.0. Deleting an account also deletes the record of the notices sent to it.
- What's new is at `/whats-new`; `/docs/whats-new` redirects there.
- A store event that keeps failing is given up on after 50 tries, about a day, instead of being tried forever.
- The storage e2e test also fails on an undisclosed cookie set on another company's domain.

### Fixed

- In the mobile app, a screen longer than the phone began under its clock and camera, with Back out of reach there.
- A variable set to nothing counts as unset, a provider's `__FRESH_SIGN_IN` included. Hosting panels pass every variable
  compose names, and a blank `OAUTH_PROVIDER__MODE`, say, kept the backend from starting.
- **Security:** support signed in as somebody is refused by that session's key too, not only by its cookie.
- Deleting an account in the mobile app was always refused, however often its person proved who they are: the check read
  the browser's session. The same goes for every act in the app that asks for a proof.
- An incomplete answer posted to the OAuth consent endpoint ends on the error page instead of a server error.
- **Security:** tokens, codes and searches in an address no longer reach Sentry or the backend's logs: a path is written
  as its route (`/v0/invitation-tokens/{token}/`), and queries are dropped, in errors, traces, breadcrumbs, messages and
  the worker's lines. Sentry gets no local variables or task arguments.
- A project with `SENTRY__DSN` set starts with sentry-sdk 3, which refuses an option it was given.
- **Security:** error reports from the website and the mobile app no longer carry keys, codes or queries from addresses:
  password reset, email verification and invitation links, and the requests made with them.
- The admin said a join link works while signups are closed; it works while only the invited may sign up.
- The Cookies and Storage page left out the sidebar's cookie, support's cookie, the act kept while proving who you are,
  and the push worker.
- An account is deleted after the days staff set in Settings. The page showed their number, but the deletion kept to
  `ACCOUNTS__DELETION_AFTER_DAYS`.
- A mail server refusing an account mail no longer puts the address in the logs.

### Upgrading

- If your tasks need more than two processes, set `WORKER__CONCURRENCY`. `docs/background-jobs.md` says when.
- The backend needs sentry-sdk 3.1 or later. Start it with `start_sentry(...)` from `apps/common/logging/scrub.py` in
  place of `sentry_sdk.init(...)`; it takes the same options.
- Every account counts as last used on the day the upgrade's migration runs, so nobody is warned at once.
- Run `migrate`.
- With Sign in with Apple in the app, check that `OAUTH__APPLE__CLIENT_ID` holds both ids, the Services ID first.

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
