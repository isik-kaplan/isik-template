# Two-factor authentication

People add an authenticator app or a passkey on their profile; recovery codes come with the first one.
`{{ cookiecutter.config_prefix }}__MFA__ENABLED=false` hides it all and stops asking for it at sign-in, keeping what people set up.

`{{ cookiecutter.config_prefix }}__MFA__REQUIRED` says who must have one: `off`, `superusers`, `staff` (staff and superusers), `everyone`,
or a dotted path to a rule of your own - a `Q` over users, or an argless function returning one or a queryset of
users. A bad value stops the deploy (system check `users.E101`).
Anybody whose **Require two-factor sign-in** setting is on, which staff may force, must have one too. Signed in
without one, they reach only `users/me`, signing in and out, proving it is them, and the factors themselves:
everything else answers 403 with `X-Second-Factor-Required: 1` and code `second_factor_required`, and web and
mobile send them to set one up. `{{ cookiecutter.config_prefix }}__MFA__REQUIRED_FROM` (YYYY-MM-DD) gives people until that day: before it they
see a banner, and the daily `remind_of_second_factor` task tells each of them once when the rule starts to
cover them, a week before and the day before, by mandatory notices.

{% if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" -%}
A token never proves a second factor itself. With `{{ cookiecutter.config_prefix }}__MFA__PAUSE_TOKENS=true`, the tokens
of somebody who must have one and doesn't answer 403 until they set one up; off, tokens
made earlier work until they expire.

{% endif -%}
Whoever holds `users:manage:user` can **Reset 2FA** on a person's admin
page, for somebody who lost their phone: it deletes their factors and recovery codes, after a fresh proof, is
audited (`mfa.reset`), and the person is told whatever they chose to hear about.

## The secrets behind it

What an authenticator app and the recovery codes are worked out from is stored enciphered with
`{{ cookiecutter.config_prefix }}__CREDENTIAL_KEY`. Without that key they are stored in the clear, and `check --deploy` warns
(`users.W103`). Those stored before there was a key are enciphered by the next `migrate`; backups made before that
still hold them as they were. Keep a copy of the key: without it nobody can use their app or their codes, and each has
to have their two-factor reset.

## A rule of your own

Any module will do. A function is read again each time, so it may ask the database:

```python
# apps/users/mfa_rules.py
from django.db.models import Q


def editors():
    return Q(groups__name="Editors")
```

Then `{{ cookiecutter.config_prefix }}__MFA__REQUIRED=apps.users.mfa_rules.editors`.

## Watch out for

- Set up your own factor before a rule covers you.
- An authenticator app or a passkey counts. Recovery codes alone don't.
- `site` hands the rule{% if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}, the date and the token pause{% else %} and the date{% endif %} to staff, who choose among the presets only: see
  [site settings](site-settings.md).
