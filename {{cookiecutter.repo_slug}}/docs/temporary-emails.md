# Temporary email addresses

Some addresses are made to be thrown away: they last ten minutes, and nothing sent later arrives. With refusing on,
nobody can sign up with one, or change to one.

No list of them ships with this project. They change every day, so bring one of your own.

## Switching it

`{{ cookiecutter.config_prefix }}__ACCOUNTS__REFUSE_TEMPORARY_EMAILS`: `on`, `off` or `site`, `{{ cookiecutter.refuse_temporary_emails }}` here by default. `site` hands it to staff: see
[site settings](site-settings.md). The admin's **Email domains** page says when refusing is on but no list names a
domain, since everybody is let in then.

## The lists

Whoever holds `users:manage:site_settings` adds them under **Email domains**; other staff read them. A list either refuses
its domains or always allows them, and gets them one of two ways:

- **Typed in**, or filled from a file: a domain a line. `@example.com` and `*.example.com` mean `example.com`, and what
  follows a `#` is a note. A line that names no domain is refused, with the line in the answer.
- **A link** to the same kind of text, read every day. Lines that name no domain are passed over.

```
# Ours
throwaway.example
mail.example   # and everything under it, such as eu.mail.example
```

## How it works

`apps/users/temporary_emails.py` looks an address's domain up, and every domain it is under, each time somebody signs
up{% if cookiecutter.social_login != "excluded" %}, a provider's address included,{% endif %} or adds an address.

- A domain on a list that always allows gets in, whichever other list has it.
- Apple's hidden addresses always get in: they belong to the person for good.
{%- if cookiecutter.invitations != "excluded" %}
- Somebody invited by email gets in with the address invited. A join link is no such exception.
{%- endif %}
- An account that already has such an address keeps it, and signs in as before.
- A link that stops answering, turns out empty or grows past 5 MB leaves the domains read last in force. The page shows
  why, and the logs get `email_domains.unreadable`.

The links are read by the scheduled task `refresh_email_domain_lists`, once as soon as a link is saved and then daily.
Run it from **Scheduled tasks** to read them now.

## Watch out for

- The server fetches a link from a public address only, over the same guard as webhooks, and follows no redirect. Give
  the address the text itself is at.
- Whoever controls a link decides who may sign up. Take one you trust, and keep a list that always allows the domains you
  can't do without.
- It stops the domains on your lists and nothing else. Somebody with a domain of their own gets around it.
