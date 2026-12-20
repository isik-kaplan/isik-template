import { apiOrigin } from '@/lib/config'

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
  }
}

Sentry.init(sentryOptions())
