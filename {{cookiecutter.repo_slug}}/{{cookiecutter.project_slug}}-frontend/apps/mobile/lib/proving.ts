import { useSyncExternalStore } from 'react'

// The proof being asked for, which every request refused meanwhile waits on.
let asked: { answer: Promise<boolean>; settle: (proved: boolean) => void } | undefined
const listeners = new Set<() => void>()

function changed(): void {
  for (const listener of listeners) listener()
}

/** Shows the prove screen over the one that is open; whether they then proved it is them. */
export function askToProve(): Promise<boolean> {
  if (!asked) {
    // The promise calls this back before it is made.
    let settle!: (proved: boolean) => void
    const answer = new Promise<boolean>((resolve) => (settle = resolve))
    asked = { answer, settle }
    changed()
  }
  return asked.answer
}

/** Closes the prove screen: what waited is sent again once proved, and stays refused otherwise. */
export function settleProving(proved: boolean): void {
  const waiting = asked
  asked = undefined
  waiting?.settle(proved)
  changed()
}

function listen(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether a proof is being asked for. */
export function useProving(): boolean {
  return useSyncExternalStore(listen, () => asked !== undefined)
}
