# Activity log

Everything that happened to an account, newest first: `/profile/activity` on the website, and Activity log under Details in
the app. [Notifications](notifications.md) are a different thing: the few events worth telling somebody about. The log
has everything recorded, whether anybody was told or not.

It is the account's history (`/v0/users/{id}/history/`) with that of the rows hanging off it. Each row says its `part`,
and `about` says which one it was. `?part=` narrows it, repeated for several, and `happened_from` and `happened_until`
take days, in the reader's own time zone (`X-Time-Zone`). `history/counts/` says how many there are of each part, and
`history/days/?month=2031-03-01` which days of a month have any, which the day picker marks, on the website
and in the app.

Database triggers write it, in the same transaction as the change, so nothing in the code has to remember to. It starts
the day a table is first tracked, and an account's erasure takes it along.

Email addresses, second factors, sessions and connections are tables of the sign-in library. `RecordedEmail` and the
models beside it in `apps/users/models/` track them through proxies that leave out every secret and IP address: a
history outlives the row it is of.

## Adding a part

For a model of yours with a `user`, tracked with `@track_events`:

1. In `apps/users/activity.py`, add a `HistoryStream` to `PARTS`, naming the columns whose changes may be shown, and the
   column that says which one it is to `ABOUT`.
2. In the web app, give it a label and its wording in `src/lib/activity.ts`, and an icon in `ActivityTimeline.tsx`.
3. In the mobile app, the same in `lib/activity.ts`.

Until it has wording, its rows say that something changed on the account.
