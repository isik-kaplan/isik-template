# Sensitive actions and locking sign-in down

Acts that change who can get into an account (adding, removing or promoting an email, setting a first
password{% if cookiecutter.social_login != "excluded" %}, connecting or disconnecting a provider{% endif %}, ending another session) ask the person to prove it
is them again first: the API answers with `X-Reauthentication-Required: 1`, and the frontend sends
them to `/auth/prove` and back. A proof is spent by the one act it was asked for. Somebody with a
password types it, or uses a second factor.
{%- if cookiecutter.social_login != "excluded" %} Somebody who signed up through an OpenID Connect issuer, or Google with its session
age claims on (`OAUTH__<ID>__FRESH_SIGN_IN`), signs in there again (it has to report a fresh
`auth_time`); anybody without a password can also set one from an emailed
link. With `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY` (sign-in through providers only, see [social login](social-login.md)) nobody has a
password here, so a code emailed to a verified address takes the password's place and no link sets one.
{%- if cookiecutter.include_mobile %} On an iPhone,
somebody with Apple linked can also confirm through Apple's own sheet: its token carries a nonce the server issued
and a fresh `auth_time`. Google's free sign-in library puts no nonce in its token, so Google is not offered there.
{%- endif %}
{%- endif %}

`apps/users/tests/test_reauthentication_gate.py` fails until every routed write is classified
as gated or not an act.

## Locking sign-in down

For an incident, the admin's [site settings](site-settings.md) hold a "who may sign in" ladder (everyone, staff,
superusers only). Raising it signs out everybody it excludes straight away and refuses them every way in; only a superuser can choose the top rung.

## Asking for a proof in your own view

Mix `ProvesWhoTheyAre` into the viewset and name its acts. `None` asks for the whole action; a set of fields asks only
when the body changes one of them:

```python
from apps.common.api.reauthentication import ProvesWhoTheyAre
from apps.common.api.viewsets import BaseModelViewSet


class PayoutViewSet(ProvesWhoTheyAre, BaseModelViewSet):
    model = Payout
    endpoint = "payouts"
    reauthentication_acts = {"create": None, "partial_update": {"iban"}}
```

On the web, wrap the call in `useResumableAct` (`lib/pendingAct.ts`): it finishes the act when the person comes back
from proving who they are. A form goes in `useResumableForm`, which carries what was typed. Sent from anywhere else, a
request that may need a proof throws, so a forgotten one is found the first time it runs.{% if cookiecutter.include_mobile %} The app needs nothing: see
[the app](mobile.md).{% endif %}

## Watch out for

- Raising who may sign in is audited as `login_policy.swept`, with how many sessions it ended.
- The site settings' **Email the people this signs out** is off by default. Leave it off during a breach.
