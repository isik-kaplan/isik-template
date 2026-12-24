// What was typed on a screen the prove screen took the place of: it is drawn afresh on the way back, and would have
// forgotten it. In memory alone, for one screen at a time, and handed back once.
let kept: { screen: string; draft: unknown } | undefined

export function keepDraft(screen: string, draft: unknown): void {
  kept = { screen, draft }
}

export function takeDraft<T>(screen: string): T | undefined {
  if (kept?.screen !== screen) return undefined
  const { draft } = kept
  kept = undefined
  return draft as T
}
