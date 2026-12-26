# The mobile app

An Expo app for iOS and Android, on the same backend as the website: signing up and in, the profile, notifications and
push{% if cookiecutter.billing != "excluded" %}, and subscriptions through the stores{% endif %}. The admin is on the web alone.

## Running it

The app (`{{ cookiecutter.project_slug }}-frontend/apps/mobile`) runs beside the compose stack. `bin/{{ cookiecutter.repo_slug }} mobile ios` or
`... android` starts it against that stack. By hand, two env vars, which Expo embeds at build time, point it at a
backend:

```
cd {{ cookiecutter.project_slug }}-frontend/apps/mobile
EXPO_PUBLIC_API_ORIGIN=http://api.{{ cookiecutter.domain }} EXPO_PUBLIC_AUTH_ORIGIN=http://auth.{{ cookiecutter.domain }} npm run start
```

The iOS Simulator shares this machine's own `/etc/hosts`, so the domain above works as-is. A
physical device or the Android emulator doesn't - point at this machine's LAN IP instead (or
`10.0.2.2` for the Android emulator specifically).

Crashes and errors go to Sentry, or anything that speaks its protocol such as GlitchTip, when a build sets
`EXPO_PUBLIC_SENTRY_DSN`; `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` mirrors
`{{ cookiecutter.config_prefix }}__SENTRY__TRACES_SAMPLE_RATE`, so a trace is sampled with the backend's. Unset, nothing is sent.

Everything a build reads, inlined when it is built; a store build refuses to start without the ones
`apps/mobile/release.config.json`'s `env` names:

| Variable | What it is | Unset |
|---|---|---|
| `EXPO_PUBLIC_API_ORIGIN` | The backend's API origin | Required |
| `EXPO_PUBLIC_AUTH_ORIGIN` | Its auth origin; the web app's is this without `auth.` | Required |
| `EXPO_PUBLIC_SENTRY_DSN` | Where errors are reported | Nothing is sent |
| `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | `{{ cookiecutter.config_prefix }}__SENTRY__TRACES_SAMPLE_RATE` | 0 |
| `EXPO_PUBLIC_NAME_REQUIREMENT` | `{{ cookiecutter.config_prefix }}__ACCOUNTS__NAME_REQUIREMENT` | {{ cookiecutter.name_requirement }} |
{%- if cookiecutter.phone != "excluded" %}
| `EXPO_PUBLIC_PHONE_ENABLED` | `{{ cookiecutter.config_prefix }}__ACCOUNTS__PHONE__ENABLED` | {{ "true" if cookiecutter.phone_enabled == "on" else "false" }} |
{%- endif %}
{%- if cookiecutter.legal_documents != "excluded" %}
| `EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED` | `{{ cookiecutter.config_prefix }}__LEGAL_DOCUMENTS__ENABLED` | {{ "true" if cookiecutter.legal_documents != "none" and cookiecutter.legal_documents_enabled == "on" else "false" }} |
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
| `EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED` | `{{ cookiecutter.config_prefix }}__PERSONAL_ACCESS_TOKENS__ENABLED` | {{ "true" if cookiecutter.personal_access_tokens == "on" else "false" }} |
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
| `EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED` | `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ENABLED` | {{ "true" if cookiecutter.social_login == "on" else "false" }} |
| `EXPO_PUBLIC_SOCIAL_LOGIN_ONLY` | `{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__ONLY` | {{ cookiecutter.social_login_only|lower }} |
| `EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS` | The native buttons shown: google, apple | None |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google's Web application client, which native sign-in asks for a token | Google's button fails |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google's iOS client | Google's button fails on iOS |
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
| `EXPO_PUBLIC_BILLING_ENABLED` | `{{ cookiecutter.config_prefix }}__BILLING__ENABLED` | {{ "true" if cookiecutter.billing == "on" else "false" }} |
| `EXPO_PUBLIC_BILLING_ENTITLEMENTS` | `{{ cookiecutter.config_prefix }}__BILLING__ENTITLEMENTS` | None: a purchase opens nothing until the backend grants it |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat's public SDK key for the App Store | Nothing is sold on iOS |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | RevenueCat's public SDK key for Google Play | Nothing is sold on Android |
{%- endif %}

{% if cookiecutter.social_login != "excluded" -%}
The native Google/Apple sign-in buttons show when `EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS` (inlined at
build time, like the two origins above) names `google` or `apple` - set it to the backend's own
`{{ cookiecutter.config_prefix }}__SOCIAL_LOGIN__PROVIDERS`; `EXPO_PUBLIC_SOCIAL_LOGIN_ONLY` mirrors `..._SOCIAL_LOGIN__ONLY`
the same way. With sign-in through providers only, the app signs in only through these two, so a project
whose providers are all OpenID Connect signs in on the web alone. They (`apps/mobile/lib/nativeSignIn.ts`)
need a custom dev client, not Expo Go - `npx expo run:ios` / `npx expo run:android` (or an EAS development build) after adding
your own real credentials. Google wants one OAuth client per platform, all in the same Google Cloud project:

- **Web**: the backend's, its ID and secret in `{{ cookiecutter.config_prefix }}__OAUTH__GOOGLE__CLIENT_ID` and `..._CLIENT_SECRET`. The
  app asks Google for a token for this client, so its ID is also `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- **iOS**: its ID in `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`; `app.config.ts` registers its reversed form as the app's URL scheme.
- **Android**: the app's package and signing certificate's SHA-1 - nothing to set here, Google finds it by those.

For Apple, the iPhone's own sheet, which needs a provisioning profile with the Sign in with Apple capability enabled, and
on Android Apple's page in the browser. For Android, add `https://auth.{{ cookiecutter.domain }}/v0/app/auth/provider/apple/answer` to the
return URLs of the Services ID in `{{ cookiecutter.config_prefix }}__OAUTH__APPLE__CLIENT_ID`. Until those exist, the
buttons render but the native pickers will fail to open.

{% endif -%}
`EXPO_PUBLIC_NAME_REQUIREMENT` mirrors `{{ cookiecutter.config_prefix }}__ACCOUNTS__NAME_REQUIREMENT` the same way, so the
app's signup asks for the names the backend does; unset, both use the answer given at generation.

Push needs a development build too. The app asks to notify once signed in, registers the phone's own APNs or
FCM token with the backend (not an Expo push token) and forgets it at logout; a tapped push opens the
Notifications screen. iOS needs the Push Notifications capability on its provisioning profile; Android needs
Firebase's `google-services.json`, named by `GOOGLE_SERVICES_FILE` at build time. A development build's APNs
token is the sandbox's, so it registers as such.

## Links and passkeys

Emailed password-reset{% if cookiecutter.invitations != "excluded" %}, confirmation and invitation{% else %} and confirmation{% endif %} links point at the website and open in the app when it is installed, once
`{{ cookiecutter.config_prefix }}__APP_LINKS__APPLE_TEAM_ID` and `{{ cookiecutter.config_prefix }}__APP_LINKS__ANDROID_CERT_SHA256` are set, for the
website and for the build. The same two let the app use the website's passkeys. [SETUP.md](../SETUP.md#10-the-mobile-app)
says where to find each value.

{% if cookiecutter.oauth_provider != "excluded" -%}
Links of [other apps signing in](oauth-provider.md#in-the-mobile-app) open in the browser even with the app installed:
consent is the browser's to give.

{% endif -%}
## Building and publishing

`bin/{{ cookiecutter.repo_slug }} publish ios` and `bin/{{ cookiecutter.repo_slug }} publish android` build, sign and upload a release from this
machine, with no build service. `--until build` stops at the signed file and `--dry-run` only checks the
configuration. The once-per-app steps, from the signing keys to the store records, are in
[SETUP.md](../SETUP.md#10-the-mobile-app).

- `{{ cookiecutter.project_slug }}-frontend/apps/mobile/app.config.ts` holds the app's identity. Raise `ios.buildNumber` and
  `android.versionCode` there for every upload.
- `{{ cookiecutter.project_slug }}-frontend/apps/mobile/release.config.json` holds what a release needs: the team, the track, the
  permissions the Android bundle may ask for, and the variables a store build must have.
- `{{ cookiecutter.project_slug }}-frontend/packages/brand` holds the name and the one icon every size is made from.

## Adding a screen

A file under `{{ cookiecutter.project_slug }}-frontend/apps/mobile/app/(authenticated)/` is a screen for somebody signed in, at its own path. Call the API
through `getApi()`, which carries the session and opens the proof screen when the API asks for one:

```tsx
import { useEffect, useState } from 'react'

import { Heading, Screen, Text } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

export default function Languages() {
  const { t } = useTranslation()
  const [offered, setOffered] = useState<string[]>([])
  useEffect(() => {
    getApi()
      .languages()
      .then(({ data }) => setOffered(data?.offered ?? []))
  }, [])
  return (
    <Screen testID="languages" back>
      <Heading testID="languages-heading">{t('languagesHeading')}</Heading>
      <Text testID="languages-offered">{offered.join(', ')}</Text>
    </Screen>
  )
}
```

Add its words to `{{ cookiecutter.project_slug }}-frontend/apps/mobile/lib/locales/en.json`.
{% if cookiecutter.oauth_provider != "excluded" %}
The proof screen takes the place of the one that asked for it, which is drawn afresh on the way back. A form that would
lose what was typed keeps it with `keepDraft` and starts from `takeDraft` (`lib/drafts.ts`); the person presses the
button again.
{% endif %}
{% if cookiecutter.offline != "excluded" -%}
## Without internet

While [working offline](offline.md) is on, the app keeps the inbox and the account details on the phone. Marking a
notification read and changing a name wait there and are sent later; everything else needs internet. Profile, Working
offline lists what waits and lets the person cancel it, choose between two versions of a name, or go offline on purpose.

The copy is deleted when they sign out, with a warning first if something waits, when somebody else signs in, when the
server turns this off, and when it is past its days with nothing waiting in it.

To let another screen work this way, first [declare its table](offline.md#your-own-models). `useOnDevice` then says when to
show the phone's copy, and makes changes there:

```tsx
const { leads, lead, data, waiting, change } = useOnDevice('notes', (copy) => copy.query('notes'))
// No answer from the server: show the phone's copy from here on.
if (hadNoAnswer(response)) lead(true)
const shown = leads ? data : fromTheServer
```

Write to the API while it answers, and call `change(id, patch)` when `leads` is true or a request got no answer. It returns
false when the phone has no such row. Put `<WaitingNote>` beside a row that is in `waiting`, and give the table its words in
`app/(authenticated)/profile/offline.tsx`, which knows only names and notifications.

{% endif -%}
## Watch out for

- Every `EXPO_PUBLIC_` value is fixed when the app is built. Changing the server's setting later changes nothing in an
  installed app, so change both together.
- An installed app outlives a deployment. Keep the API answering what the last published version asks for.
- How long the app stays signed in is a server setting: see [app sessions](app-sessions.md).
- Its tests, the end-to-end flows included, are in [development.md](development.md#testing).
{%- if cookiecutter.offline != "excluded" %}
- Working offline uses `expo-sqlite`, which is native code: an app built before it was added needs a new development build
  and a new store version.
{%- endif %}
