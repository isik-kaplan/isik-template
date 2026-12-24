import { apiOrigin } from '@/lib/config'

import { addressScrubber, scrubTransport } from '@{{ cookiecutter.repo_slug }}/api'

import * as Sentry from '@sentry/react-native'

/**
 * Build-time, like the web client's: the same DSN and sample rate settings, under EXPO_PUBLIC_ names. Off unless the
 * DSN is set, and the rate is 0 unless set, so a trace is sampled with the backend's or not at all.
 */
export function sentryOptions() {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN
  return {
    dsn,
    enabled: Boolean(dsn),
    tracesSampleRate: Number(process.env.EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? 0),
    // The header that joins a trace to the backend's goes only to this deployment's API.
    tracePropagationTargets: dsn ? [apiOrigin()] : [],
    // iOS's own record of each request's address, which no JavaScript sees; the SDK's own is kept, and scrubbed.
    enableNetworkBreadcrumbs: false,
  }
}

// The app's own addresses that say something: the emailed links, and the screens' first part.
{% if cookiecutter.invitations != "excluded" -%}
const { envelope, value } = addressScrubber([
  '/auth/password-reset/:key',
  '/auth/verify-email/:key',
  '/auth/invitation/:token',
  '/profile',
])
{%- else -%}
const { envelope, value } = addressScrubber(['/auth/password-reset/:key', '/auth/verify-email/:key', '/profile'])
{%- endif %}

/** Starts Sentry with no key, code or query of an address in anything it sends. The only way in: sentry.test.ts fails
 *  on a Sentry.init anywhere else. Give it hooks of your own freely, they run before this. Breadcrumbs are scrubbed as
 *  they're left too: the phone's own SDK keeps a copy, and sends it with a native crash. */
export function startSentry(options: Sentry.ReactNativeOptions): void {
  Sentry.init({
    ...options,
    beforeBreadcrumb: (breadcrumb, hint) =>
      value(
        options.beforeBreadcrumb ? options.beforeBreadcrumb(breadcrumb, hint) : breadcrumb
      ) as Sentry.Breadcrumb | null,
  })
  // Beside Metro's dev server the SDK doesn't start, and there is no client.
  scrubTransport(Sentry.getClient()?.getTransport(), envelope)
}

startSentry(sentryOptions())
