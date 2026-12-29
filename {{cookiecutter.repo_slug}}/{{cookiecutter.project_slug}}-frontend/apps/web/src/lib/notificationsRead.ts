const READ = 'notifications-read'

/** Says on window that one notification was read, or with `null` all of them: a page may show them in two places. */
export function tellRead(id: string | null, at: string) {
  window.dispatchEvent(new CustomEvent(READ, { detail: { id, at } }))
}

/** Calls back on each one read, until the answer is called. */
export function onRead(callback: (id: string | null, at: string) => void): () => void {
  const heard = (event: Event) => {
    const { id, at } = (event as CustomEvent<{ id: string | null; at: string }>).detail
    callback(id, at)
  }
  window.addEventListener(READ, heard)
  return () => window.removeEventListener(READ, heard)
}
