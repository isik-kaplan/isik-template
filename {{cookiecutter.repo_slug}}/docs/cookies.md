# Cookies, analytics and consent

`/docs/storage` lists what the site stores in a browser, for how long and who sets it, from
`apps/web/src/legal/storage.json` and what is switched on. The footer links it. Out of the box all of it is needed for
signing in or remembers a choice the visitor made, so it is disclosed and nobody is asked: there is no banner.

Each row has an **Allowed** checkbox. What the site can't work without is ticked for good. The theme, the sidebar, the
time zone, notifications and Google Analytics can be unticked: what was stored is deleted, and isn't stored again. It holds for one
browser and one address, so the admin has its own.

Whoever is signed in also has their time zone kept on their account, for the times in their mail. Unticking it stops the
browser saying it; the account keeps the last one it heard.

## Counting visits

`{{ cookiecutter.config_prefix }}__ANALYTICS__TOOL` is `none`, `plausible`, `umami` or `google`, `{{ cookiecutter.analytics }}` here by default. It counts nothing until
`{{ cookiecutter.config_prefix }}__ANALYTICS__SITE` names what to count for. `{{ cookiecutter.config_prefix }}__ANALYTICS__HOST` is the address of a
Plausible or Umami you host yourself. All three are read at runtime, so a change is a restart.

- Plausible and Umami store nothing in the browser, so nobody is asked.
- Google Analytics is loaded only after **Accept**. The choice is asked for again after 180 days, and changed on
  `/docs/storage`. A browser that sends Do Not Track or Global Privacy Control counts as a no.

The admin is never counted{% if cookiecutter.include_mobile %}, and the mobile app counts nothing{% endif %}.

Every tool is sent a page's pattern, never the keys in its address or its query. Add a new page to `COUNTED_PAGES` in
`apps/web/src/lib/analyticsView.ts`, or it is counted as `/other`:

```ts
  '/reports',
  '/reports/:id',
```

## Adding something else that needs consent

Advertising, embedded content from elsewhere, or anything else not strictly necessary needs consent before anything is
set, under GDPR and the ePrivacy rules. `apps/web/src/components/app-legal/SiteAnalytics.tsx` is the pattern: it asks,
with accept and reject offered equally, and starts Google only once accepted.

- Keep the choice as `apps/web/src/lib/analyticsChoice.ts` does, and load the script only once it is given.
- Let people change their mind on `/docs/storage`, and remove what the refused tool had set, as `forgetGoogle()` does.
- Anything of the site's own that it works without can be left to the visitor: give it `"choice": "keep"` in
  `storage.json`, and ask `mayKeep(name)` from `apps/web/src/lib/storageChoices.ts` before each write.
- List each new item in `storage.json` with its purpose, and name the service and what it receives in the privacy policy.

## Watch out for

- `e2e/playwright/tests/legal/storage-disclosure.spec.ts` signs up, signs in and walks the site, then fails on any cookie
  or storage key the page leaves out.
- Raise `CHOICE_VERSION` in `analyticsChoice.ts` when the banner's wording, or what is sent, changes. Everybody is then
  asked again.
- With Google, turn off "Page changes based on browser history events" in the stream's enhanced measurement, or it
  counts pages itself, with their real addresses.
