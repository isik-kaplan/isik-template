// Counting with these and not with a `for (let ...)` keeps a slip from ever running for good.

/** 0, 1, 2 and so on, `many` of them. */
export const upTo = (many: number) => Array(many).keys()

/** The whole numbers from `from` to `to` that are on a side of `size`. */
export function within(from: number, to: number, size: number): number[] {
  const first = Math.max(0, Math.ceil(from))
  return Array.from({ length: Math.min(size - 1, Math.floor(to)) - first + 1 }, (_, i) => first + i)
}
