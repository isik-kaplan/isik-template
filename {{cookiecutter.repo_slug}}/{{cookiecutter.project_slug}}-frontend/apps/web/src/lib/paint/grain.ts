import { type Chance, chance } from '@/lib/paint/chance'
import { upTo } from '@/lib/paint/counting'

/** The side of a tile of grain, a power of two so that `& WRAP` repeats it. */
export const TILE = 512
export const WRAP = TILE - 1
export const ALL = TILE * TILE - 1

/** A tile of layered noise that repeats, from 0 to 1. */
function noise(cells: number, octaves: number, rnd: Chance): Float32Array {
  const out = new Float32Array(TILE * TILE)
  for (const octave of upTo(octaves)) {
    const across = cells * 2 ** octave
    const loud = 0.52 ** octave
    const grid = Float32Array.from({ length: across * across }, rnd)
    const steps = Array.from({ length: TILE }, (_, i) => {
      const at = (i * across) / TILE
      const cell = Math.floor(at)
      const part = at - cell
      return { cell, next: (cell + 1) % across, share: part * part * (3 - 2 * part) }
    })
    steps.forEach((row, y) => {
      const a = row.cell * across
      const b = row.next * across
      steps.forEach(({ cell, next, share }, x) => {
        const top = grid[a + cell] + (grid[a + next] - grid[a + cell]) * share
        const low = grid[b + cell] + (grid[b + next] - grid[b + cell]) * share
        out[y * TILE + x] += (top + (low - top) * row.share) * loud
      })
    })
  }
  const lowest = out.reduce((a, b) => Math.min(a, b))
  const highest = out.reduce((a, b) => Math.max(a, b))
  return out.map((value) => (value - lowest) / (highest - lowest))
}

export type Grain = {
  /** Where paint pools and blooms. */
  cloud: Float32Array
  /** How ragged an edge is. */
  rag: Float32Array
  /** The tooth of the paper. */
  tooth: Float32Array
}

let made: Grain | undefined

/** The same for every picture, and made once: with the first of them. */
export function grain(): Grain {
  if (!made) {
    const rnd = chance(7)
    made = { cloud: noise(4, 5, rnd), rag: noise(24, 3, rnd), tooth: noise(100, 2, rnd) }
  }
  return made
}
