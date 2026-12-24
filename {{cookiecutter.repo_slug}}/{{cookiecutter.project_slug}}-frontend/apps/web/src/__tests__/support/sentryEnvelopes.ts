import { COUNTED_PAGES } from '@/lib/analyticsView'

import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/** Marks every secret below, so one left anywhere in an envelope is found by it. */
export const MARK = 'K3Y'
export const API = 'https://api.example.test'

/** Each page with its variable parts filled, and every one with a key in its query and fragment. */
export const addressesOf = (key: string) =>
  COUNTED_PAGES.map((page) => `${page.replace(/:\w+/g, key)}?next=/auth/invitation/${key}&email=${key}#${key}`)

/** Every request the clients make with a secret or an address of somebody's in its path or query. */
export const requestsOf = (key: string) => [
  `${API}/v0/invitation-tokens/${key}/`,
  `${API}/v0/invitation-tokens/${key}/claim/`,
  `${API}/v0/invitation-tokens/${key}/decline/`,
  `${API}/v0/device-authorizations/${key}/`,
  `${API}/v0/device-authorizations/${key}/approve/`,
  `${API}/v0/device-authorizations/${key}/deny/`,
  `${API}/v0/users/?search=${key}`,
  `${API}/v0/app/auth/provider/apple/authorize?state=${key}`,
  `https://auth.example.test/o/authorize/?client_id=x&state=${key}`,
  `https://storage.example.test/bucket/${key}?X-Amz-Signature=${key}`,
]

/** A transport that keeps what it's given, as it would go over the wire, in place of sending it. */
export function keptEnvelopes() {
  const sent: string[] = []
  const transport = () => ({
    send: async (envelope: unknown) => {
      sent.push(JSON.stringify(envelope))
      return {}
    },
    flush: async () => true,
  })
  /** The items of one type, of everything sent. */
  const items = (type: string) =>
    sent
      .flatMap((envelope) => (JSON.parse(envelope) as [unknown, [{ type: string }, unknown][]])[1])
      .filter(([header]) => header.type === type)
      .map(([, payload]) => payload as Record<string, unknown>)
  return { sent, transport, items }
}

const load = createRequire(import.meta.url)

/** One of the SDK's own builds: the package's exports pick by runtime, and a test has only node's. */
export const sentryBuild = (file: string) =>
  load(join(dirname(load.resolve('@sentry/nextjs/package.json')), 'build/cjs', file)) as Record<string, unknown>
