/** Chance that repeats: the same seed gives the same numbers, from 0 up to 1. */
export type Chance = () => number

export function seedOf(text: string): number {
  let hash = 2166136261
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return hash >>> 0
}

export function chance(seed: number): Chance {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Somewhere from `from` to `to`. */
export const between = (rnd: Chance, from: number, to: number) => from + rnd() * (to - from)

/** A whole number from `from`, `many` of them possible. */
export const whole = (rnd: Chance, from: number, many: number) => from + Math.floor(rnd() * many)

export const oneOf = <Item>(rnd: Chance, items: readonly Item[]): Item => items[whole(rnd, 0, items.length)]

export function shuffled<Item>(rnd: Chance, items: readonly Item[]): Item[] {
  return items
    .map((item) => ({ item, at: rnd() }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item)
}
