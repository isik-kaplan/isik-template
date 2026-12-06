import type { NextConfig } from 'next'

import { SENTRY_TUNNEL_PATH } from './src/lib/sentryTunnel'
import { withSentryConfig } from '@sentry/nextjs'
import path from 'path'

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '..', '..'),
  // Read at request time by path, which the standalone build's tracing cannot follow on its own.
  outputFileTracingIncludes: { '/legal/[doc]': ['./src/legal/**/*.md'] },
}

// SENTRY_ORG and SENTRY_PROJECT come as build args and SENTRY_AUTH_TOKEN as a build secret. Without the token no
// source maps are made at all, so none can be left in .next/static for anyone to fetch.
export default withSentryConfig(nextConfig, {
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: SENTRY_TUNNEL_PATH,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, deleteSourcemapsAfterUpload: true },
})
