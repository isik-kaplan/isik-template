# App sessions

How long somebody stays signed in to the mobile app. Using the app renews it, so only a phone left alone is signed out.
Browser sessions are apart: they last Django's own two weeks.

## Switching it

`{{ cookiecutter.config_prefix }}__ACCOUNTS__APP_SESSION_DAYS` is the number of days unused, {% if cookiecutter.app_session_days == "site" %}`site`{% else %}{{ cookiecutter.app_session_days }}{% endif %} here by default. `0` keeps the app signed in until the
person signs out. `site` leaves the number to staff, in the admin's [site settings](site-settings.md).

## How it works

`apps/users/app_sessions.py` is allauth's token strategy (`HEADLESS_TOKEN_STRATEGY`). It sets the lifetime when the app
signs in, and renews it once half of it has passed, so a request costs no write most of the time.

The app keeps its session token in the phone's secure storage. A request made outside the API client, such as an
image's, sends it itself:

```tsx
import { apiOrigin } from '@/lib/config'
import { sessionHeaders } from '@/lib/session'

const source = { uri: `${apiOrigin()}${path}`, headers: await sessionHeaders() }
```

## Watch out for

- A shorter lifetime reaches a session already open the next time it is renewed, not at once. To end sessions at once,
  raise who may sign in: see [sensitive actions](sensitive-actions.md).
- Deleting an account, or raising who may sign in, ends the app's sessions as it does a browser's.
