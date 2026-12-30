import { getSafeRedirect } from '@isikk/core/next/request'

export const PROVE_PATH = '/auth/prove'

// Marks "prove it is you, then retry", which a status code alone can't tell from "not allowed".
export const REAUTHENTICATION_REQUIRED_HEADER = 'X-Reauthentication-Required'

/** Only a path on this site, so a crafted link can't use the prove page to send anybody elsewhere. */
export function safeNext(next: string | undefined): string {
  return getSafeRedirect(next)
}

// Names, in the address of the page a proof goes back to, the act that runs again there.
export const RESUME_PARAM = 'resume'

/** `next` for somebody who gave up on proving: the page they came from, with nothing run again on it. */
export function withoutResuming(next: string): string {
  const url = new URL(next, 'http://localhost')
  url.searchParams.delete(RESUME_PARAM)
  return `${url.pathname}${url.search}${url.hash}`
}

export function provePath(next: string): string {
  return `${PROVE_PATH}?next=${encodeURIComponent(safeNext(next))}`
}
