# Email that comes back

When a mail server says an address doesn't exist, our notices stop going to it. Everything else a notice goes to, the
inbox and phones, still gets it, and what somebody asks for themselves, such as a new password, is always tried.

## What counts

`judged()` in `apps/users/refused_addresses.py` reads the server's answer:

- **No such address or domain:** the address counts as bad at once.
- **Refused without saying why:** after three such emails. The number is
  `{{ cookiecutter.config_prefix }}__EMAIL__UNCLEAR_BOUNCES`, or staff's on the [Settings page](site-settings.md) under `site`, the default.
- **A full mailbox, a server that is down, or a fault of ours:** never.

Only addresses of an account are kept, in `RefusedAddress`. A row goes when the address is confirmed, removed, or tried
again.

## What people see

- The person: a line above every page{% if cookiecutter.include_mobile %}, and on the app's home screen{% endif %}, to change the address or say it is right. Saying so
  has notices go there again, until it is refused again.
- Staff: "Mail comes back" in the list of people and on the person's page, with the server's words, and a filter.
  Whoever holds `users:manage:user` can have it written to again.

Nobody is [deleted for not using their account](inactive-accounts.md) while mail to them comes back. To find them,
narrow the list of people by "Mail to them" and the day they last used their account.

## Mail returned later

A refusal while sending is always noticed. Many servers take an email first and find out later that it can't be
delivered, and only the mail server hears of that. Stalwart can report it here:

1. Make up a long random key and set it as `{{ cookiecutter.config_prefix }}__EMAIL__BOUNCE_WEBHOOK_KEY`.
2. In Stalwart, add a webhook to `https://api.{{ cookiecutter.domain }}/v0/inbound/email/`, with that key as its signature key.
3. Have it include `delivery.dsn-perm-fail` and nothing else. The events policy starts as "exclude", which would send
   everything but that. The other refusal events leave out the exact status the server gave.

A report about an email this project didn't send in the last seven days changes nothing, so a server shared with other
apps is fine. What a report says is dropped once it is handled.

## Another mail provider

The address and the key stay; only the adapter changes:

1. Write a subclass of `isik.django.apps.inbound.mail_reports.MailReports`, as `StalwartReports` is there: how a request
   proves it is from the provider, the reports it holds, and a `Bounce` with `reported=True` for each address refused.
2. Set `{{ cookiecutter.config_prefix }}__EMAIL__BOUNCE_ADAPTER` to its path, such as `apps.notifications.mail_reports.Postmark`.

One provider is listened to at a time.

## Watch out for

- Without the reports, an address only its own server refuses later is never noticed.
- With no key set, every report is refused.
