# The admin

`admin.{{ cookiecutter.domain }}` is the web app too, not Django's admin, which is not installed: the proxy
(`apps/web/src/proxy.ts`) serves `src/app/admin/` there and sends any other path back to the app, whose
`/admin/...` addresses lead the other way. It shows each visitor the parts they may use: **People** (everybody's
account, for staff and holders of `users:manage:user`, who may also deactivate somebody, change what they may do and
put them in groups), **Groups**,{% if cookiecutter.oauth_provider != "excluded" %} **App approvals** (superusers, while the OAuth provider is on),{% endif %} **Features**, **Notifications**,
**Settings**{% if cookiecutter.legal_documents != "excluded" %}, **Scheduled tasks** and **Legal documents**{% else %} and **Scheduled tasks**{% endif %} (staff read them; changing them takes their permission).{% if cookiecutter.billing != "excluded" %} **Store events** (what the stores sent about
purchases, while billing is on) takes `billing:view:store_event` even for staff, and retrying one that failed
`billing:retry:store_event`.{% endif %} Signing in there is the app's own page{% if cookiecutter.social_login != "excluded" %}, which with `SOCIAL_LOGIN__ONLY` still takes a superuser's password{% endif %}.

Everybody who works here sees only their own parts of it, and most lists let them pick several rows: see
[bulk actions](bulk-actions.md).

## Adding a section

1. Add its path to `ADMIN_PATHS` in `apps/web/src/lib/adminPaths.ts`. The proxy serves only the paths named there.
2. Add the page at `apps/web/src/app/admin/<path>/page.tsx`, in an `AdminPage`.
3. Add it to `adminSections()` in `apps/web/src/lib/adminSections.ts`, for whoever may see it:

   ```ts
   maySeeReports(me) && { href: '/reports', labelKey: 'auth:adminReports', group: 'content' },
   ```

4. Add the label to `apps/web/src/locales/en/auth.json`, and to `preservePatterns` in `apps/web/i18next.config.ts`.

## Watch out for

- `apps/web/src/lib/access.ts` only decides what is shown. The API's permission classes decide what is allowed, so
  write both.
