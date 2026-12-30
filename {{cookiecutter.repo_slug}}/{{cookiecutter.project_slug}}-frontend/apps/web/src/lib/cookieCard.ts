const ASKED_FOR = 'cookie-card'

/** Opens the cookie card, wherever on the page it is asked for. */
export function openCookieCard(): void {
  window.dispatchEvent(new Event(ASKED_FOR))
}

/** Calls back each time it is asked for, until the answer is called. */
export function onCookieCard(callback: () => void): () => void {
  window.addEventListener(ASKED_FOR, callback)
  return () => window.removeEventListener(ASKED_FOR, callback)
}
