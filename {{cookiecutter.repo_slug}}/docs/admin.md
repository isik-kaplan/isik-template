# The admin

`admin.{{ cookiecutter.domain }}` is the web app too, not Django's admin, which is not installed: the proxy
(`apps/web/src/proxy.ts`) serves `src/app/admin/` there and sends any other path back to the app, whose
`/admin/...` addresses lead the other way. It shows each visitor the parts they may use: **People** (everybody's
account, for staff and holders of `users:manage:user`, who may also deactivate somebody, change what they may do and
put them in groups), **Groups**, **Labels**,{% if cookiecutter.oauth_provider != "excluded" %} **App approvals** (superusers, while the OAuth provider is on),{% endif %} **Features**, **Notifications**, **Announcements**,
**Settings**{% if cookiecutter.legal_documents != "excluded" %}, **Scheduled tasks** and **Legal documents**{% else %} and **Scheduled tasks**{% endif %} (staff read them; changing them takes their permission).{% if cookiecutter.billing != "excluded" %} **Store events** (what the stores sent about
purchases, while billing is on) takes `billing:view:store_event` even for staff, and retrying one that failed
`billing:retry:store_event`.{% endif %} Signing in there is the app's own page{% if cookiecutter.social_login != "excluded" %}, which with `SOCIAL_LOGIN__ONLY` still takes a superuser's password{% endif %}.

Everybody who works here sees only their own parts of it, and most lists let them pick several rows: see
[bulk actions](bulk-actions.md).

## Labels

A label marks accounts so staff can find them again: a possible test account, a partner. It never blocks, limits or
changes an account. Whoever holds `users:manage:user` makes labels under **Labels** (`apps.users.models.Label`: a name,
the reason an account gets it, and a slug for code) and puts them on somebody from that person's page, which says who
added each and when. Once there is a label, the list of people can be narrowed to those without one, with any, or with
the ones picked. Code labels an account by slug, with nobody named as adding it:

```python
user.labels.add(Label.objects.get(slug="test-account"))
```

A person's labels are in their data export with the reason, never with who added them, and go when they are erased or
anonymized.

## Who a filter finds

The list of people narrows by sign-in, staff, label, group, language, two-factor, a confirmed address, and the days they
joined and last used it. The same filters choose who gets an [announcement](notifications.md#saying-something-once): add
one to `PEOPLE_FILTERS` (`apps/users/people_filters.py`) and to `peopleFilters` (`apps/web/src/lib/peopleFilters.ts`)
and both have it. `by.date()` is one end of a range of days.
{%- if cookiecutter.phone != "excluded" %}

The search looks through names, usernames, addresses and, where accounts have them, phone numbers. The list then has a
column for the number, and a person's page says whether it is confirmed.
{%- endif %}

A list with more than five filters shows its first three, and the rest unfold beneath "More filters"; a folded one that
narrows the list shows as a tag that takes it off. So declare the most used first. `ResourceFilters` does it for every
list: `MOST` and `SHOWN` there set the numbers.

## A filter on several values

`filtersFor<Query>().many()` (`apps/web/src/components/app/Filters/filterSpec.ts`) gives any list the same menu: several
values ticked at once, any or all of them, and with `presence` also the rows with none or with whichever. The API needs
isik's `match_mode_filters()` for the values, and a `BooleanFilter` for `presence`: see `UserViewSet`.

```tsx
filtersFor<PeopleQuery>().many({
  name: 'labels',
  match: 'labels_match',
  presence: 'labelled',
  label: 'Labels',
  anyLabel: 'Everyone',
  words: { none: 'Without a label', some: 'With any label', these: 'With these' },
  options: labels.map((label) => ({ value: label.slug, label: label.name })),
})
```

## Adding a section

1. Add its path to `ADMIN_PATHS` in `apps/web/src/lib/adminPaths.ts`. The proxy serves only the paths named there.
2. Add its `resource.ts` and page in `apps/web/src/app/admin/<path>/`: see [pages and screens](frontend.md).
3. Add it to `adminSections()` in `apps/web/src/lib/adminSections.ts`, for whoever may see it:

   ```ts
   maySeeReports(me) && { href: '/reports', labelKey: 'auth:adminReports', group: 'content' },
   ```

4. Add the label to `apps/web/src/locales/en/auth.json`, and to `preservePatterns` in `apps/web/i18next.config.ts`.

## Watch out for

- `apps/web/src/lib/access.ts` only decides what is shown. The API's permission classes decide what is allowed, so
  write both.
