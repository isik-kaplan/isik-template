import { ADMIN_PATHS } from '@/lib/adminPaths'
import { COUNTED_PAGES } from '@/lib/analyticsView'

import { addressScrubber, scrubTransport } from '@{{ cookiecutter.repo_slug }}/api'

import { SENTRY_TUNNEL_PATH } from './sentryTunnel'
import * as Sentry from '@sentry/nextjs'

const { envelope } = addressScrubber([...COUNTED_PAGES, ...ADMIN_PATHS, '/admin/new', SENTRY_TUNNEL_PATH])

/** Starts Sentry with no key, code or query of an address in anything it sends. The only way in: startSentry.test.ts
 *  fails on a Sentry.init anywhere else. Give it hooks of your own freely, they run before this. */
export function startSentry(options: Parameters<typeof Sentry.init>[0]): void {
  Sentry.init(options)
  scrubTransport(Sentry.getClient()!.getTransport(), envelope)
}
