// Every fixed part of the two APIs' paths, which a report may name; addresses.test.ts holds it to both schemas.
// prettier-ignore
export const API_WORDS: readonly string[] = [
  '2fa', 'account', 'add-library', 'age', 'age-asking', 'answer', 'app', 'apple', 'approve', 'attachment-libraries',
  'attachments', 'auth', 'authenticate', 'authenticators', 'authorize', 'authorized-applications', 'browser',
  'cancel', 'carried', 'change', 'channel', 'claim', 'code', 'columns', 'config', 'confirm', 'consent-applications',
  'counts', 'current', 'data-export', 'days', 'declared', 'decline', 'delegatable-scopes', 'delete', 'delete-accounts', 'deletion',
  'deliveries', 'deny', 'device-authorizations', 'devices', 'disable', 'document-agreements', 'document-texts',
  'document-versions', 'documents', 'download', 'email', 'email-domain-lists', 'endpoints', 'feature-changes',
  'feature-effects', 'feature-grants', 'feature-settings', 'feature-summaries', 'features', 'file', 'finish-rotation',
  'force', 'forget', 'groups', 'history', 'impersonation', 'inbox', 'invitation-tokens', 'invitations', 'join-links',
  'kinds', 'labels', 'languages', 'login', 'me', 'named-in', 'next-label', 'nonce', 'notifications',
  'oauth-application-reviews', 'oauth-applications', 'one-off-notices', 'password', 'pause', 'permissions',
  'personal-access-tokens', 'phone', 'photo', 'policies', 'preview', 'profiles', 'provider', 'providers', 'publish',
  'reach', 'read', 'read-all', 'reauthenticate', 'reauthentication', 'recovery-codes', 'references', 'refused-email',
  'release', 'release-notes', 'remove-library', 'request', 'resend', 'reset', 'reset-at-restart',
  'reset-second-factors', 'restore', 'resume', 'retry', 'revoke', 'rotate-secret', 'run', 'run-again',
  'scheduled-tasks', 'scopes', 'search', 'second-factor', 'send', 'session', 'sessions', 'set-active', 'settings',
  'signup', 'site-settings', 'staff-personal-access-tokens', 'staff-webhook-deliveries', 'staff-webhook-endpoints',
  'store', 'store-events', 'subscriptions', 'support-sessions', 'task-runs', 'tasks', 'token', 'totp', 'typed',
  'types', 'unpark', 'users', 'v0', 'verify', 'versions', 'web-push-key', 'webauthn', 'withdraw',
]

/** What stands for a part of an address that isn't one of its fixed words: a key, a code, an id. */
const HIDDEN = ':id'
// Code's own names, which a stack trace is nothing without: never a page's address, see `address`.
const FILE = /\.(?:[cm]?[jt]sx?|map|css|bundle|jsbundle|hbc|node)[\d:)]*$/i
const ENCODED = /%(?:2f|22|5b)/i
const SHOWN_HEADERS = ['user-agent', 'referer', 'content-type', 'accept-language', 'host']

const shownHeader = (name: string) => SHOWN_HEADERS.includes(name.toLowerCase().replace(/_/g, '-'))

/** Whether a field is one that holds what an address carried, apart from the address: its query, a route's params. */
function carried(key: string): boolean {
  const header = /^http\.(?:request|response)\.header\.(.+)$/.exec(key)
  if (header) return !shownHeader(header[1])
  return /(?:^|[._])(?:query|query_string|fragment|search|params|cookies?)$|(?:^|\.)params\./i.test(key)
}

/**
 * Takes the secrets out of the addresses in whatever a report says. `pages` are the app's own paths: a part of an
 * address that is a word of theirs or of the APIs' stays, any other becomes :id, and queries and fragments go. So a
 * page nobody listed is hidden rather than leaked.
 */
export function addressScrubber(pages: readonly string[]) {
  const parts = pages.map((page) => page.split('/').filter((part) => part && !part.startsWith(':')))
  const words = new Set([...API_WORDS, ...parts.flat()])
  const roots = new Set(['v0', ...parts.flatMap((page) => page.slice(0, 1))])

  const hide = (path: string) =>
    path
      .split('/')
      .map((part) => {
        const [, word, punctuation] = /^(.*?)([),.;:}]*)$/s.exec(part) as RegExpExecArray
        return !word || words.has(word) ? part : `${HIDDEN}${punctuation}`
      })
      .join('/')

  function address(chunk: string): string {
    if (ENCODED.test(chunk)) return HIDDEN
    if (!chunk.includes('/')) return chunk.replace(/[?&#][^=]*=.*$/s, '')
    const bare = chunk.replace(/[?#].*$/s, '')
    const slash = bare.indexOf('/')
    const absolute = bare.startsWith('//', slash) && bare[slash - 1] === ':'
    const head = bare.slice(0, slash)
    // A scheme's own letters end the head; whatever comes before them is the sentence's.
    const scheme = absolute ? `${(/[a-z][\w+.-]{0,40}:$/i.exec(head) ?? [':'])[0]}//` : ''
    const said = (absolute ? head.slice(0, head.length - scheme.length + 2) : head).replace(/=.*$/s, '=')
    const rest = absolute ? bare.slice(slash + 2) : bare.slice(slash)
    if (/^https?:/i.test(scheme)) {
      const [, host, path] = /^(?:[^/]*@)?([^/]*)(.*)$/s.exec(rest) as RegExpExecArray
      return `${said}${scheme}${host}${path.startsWith('/_next/') && FILE.test(path) ? path : hide(path)}`
    }
    // A route may follow its slash or a bracket, (auth/invitation/..., and begin with neither: auth/invitation/...
    const isRoot = (part: string) => roots.has(part.replace(/^.*[^\w-]/s, ''))
    // With no scheme before its ://, it is no script's either, whatever it ends in.
    if (FILE.test(rest) && scheme !== '://' && !isRoot(head) && !isRoot(rest.split('/').find(Boolean) as string))
      return `${said}${scheme}${rest}`
    if (scheme) return `${said}${scheme}${hide(rest)}`
    // text/plain, Europe/Istanbul and next/dist are no addresses: one starts at its slash, or passes a page's root.
    if (/[\w).@\]-]$/.test(head) && !bare.split('/').some(isRoot)) return bare
    return `${said}${hide(rest)}`
  }

  const text = (said: string) =>
    /[/%?&#]/.test(said) ? said.replace(/[^\s"'`<>\\]+/g, (chunk) => address(chunk)) : said

  function value(given: unknown, above: readonly unknown[] = []): unknown {
    if (typeof given === 'string') return text(given)
    if (typeof given !== 'object' || given === null || ArrayBuffer.isView(given)) return given
    if (above.includes(given)) return '[Circular]'
    const inside = [...above, given]
    if (Array.isArray(given)) return given.map((item) => value(item, inside))
    const { toJSON } = given as { toJSON?: unknown }
    if (typeof toJSON === 'function') return value(toJSON.call(given), inside)
    return Object.fromEntries(
      Object.entries(given)
        .filter(([key]) => !carried(key))
        .map(([key, held]) => [
          key,
          key === 'headers' && typeof held === 'object' && held !== null
            ? value(Object.fromEntries(Object.entries(held).filter(([name]) => shownHeader(name))), inside)
            : value(held, inside),
        ])
    )
  }

  /** A Sentry envelope: its header, whose DSN says where it goes, then each item's own header and what it says. */
  function envelope<E>(sent: E): E {
    const [header, items] = sent as unknown as [{ dsn?: string }, unknown[]]
    const { dsn } = header
    return [dsn === undefined ? value(header) : Object.assign(value(header) as object, { dsn }), value(items)] as E
  }

  return { text, value, envelope }
}

type Transport = { send: (envelope: never) => unknown }

/** Puts `scrub` on the last step before anything leaves: each error, transaction, session, feedback or replay is an
 *  envelope this transport is given, after every hook and integration, whoever added them. */
export function scrubTransport(transport: Transport | undefined, scrub: <E>(envelope: E) => E): void {
  if (!transport) return
  const send = transport.send.bind(transport)
  transport.send = (envelope) => send(scrub(envelope))
}
