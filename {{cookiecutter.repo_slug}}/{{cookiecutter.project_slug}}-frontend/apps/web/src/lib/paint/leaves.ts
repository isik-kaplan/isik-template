import { type Box, type Shape, boxAround } from '@/lib/paint/Shape'
import type { Sheet, Wash } from '@/lib/paint/Sheet'
import { type Chance, between, whole } from '@/lib/paint/chance'
import { upTo } from '@/lib/paint/counting'
import type { Pigment } from '@/lib/paint/seasons'

const ROUND = Math.PI * 2

/** A small leaf of three lobes: where, how large, and how it is turned. */
export type Leaf = readonly [x: number, y: number, size: number, turn: number]

export function drawLeaf(shape: Shape, [x, y, size, turn]: Leaf, value?: 0) {
  for (const lobe of upTo(3)) {
    const angle = turn + lobe * 2.1
    shape.ellipse(
      x + Math.cos(angle) * size,
      y + Math.sin(angle) * size,
      size * (1.1 - lobe * 0.2),
      size * 0.62,
      angle,
      value
    )
  }
}

/** One leaf on its own, as they fall. */
export function fallenLeaf(sheet: Sheet, rnd: Chance, leaf: () => Pigment, at: Leaf, strength: number) {
  const [x, y, size] = at
  const room = size * 3
  sheet.wash((shape) => drawLeaf(shape, at), [x - room, y - room, x + room, y + room], leaf(), leaf(), rnd, {
    strength,
    rag: 0.5,
  })
}

// Around the lobe at each step of the rim: how far round it, how far out, and how large.
const RIM_LOBES = [
  [0, 1.25, 0.5],
  [0.85, 1.05, 0.42],
  [-0.85, 1.05, 0.42],
] as const

/** A ragged clump of leaves: a lumpy middle, a leafy rim, a few gaps in it and a few strays around it. */
function clump(rnd: Chance, cx: number, cy: number, size: number): [(shape: Shape) => void, Box] {
  const turn = rnd() * 7
  const wide = between(rnd, 1, 1.35)
  const around = (angle: number, far: number) =>
    [cx + Math.cos(angle) * far * wide, cy + Math.sin(angle) * far * 0.86] as const
  const steps = whole(rnd, 24, 12)
  const bumps = whole(rnd, 2, 3)
  const ripples = whole(rnd, 5, 3)
  const deep = between(rnd, 0.12, 0.24)
  const rim = Array.from({ length: steps }, (_, i): Leaf => {
    const angle = (i / steps) * ROUND
    const wave = deep * Math.sin(angle * bumps + turn) + 0.1 * Math.sin(angle * ripples - turn)
    const [x, y] = around(angle, size * (0.8 + wave + (rnd() - 0.5) * 0.24))
    return [x, y, size * (0.05 + rnd() ** 2 * 0.17), angle + (rnd() - 0.5) * 1.2]
  })
  const scattered = (many: number, from: number, to: number) =>
    Array.from({ length: many }, (): Leaf => {
      const [x, y] = around(rnd() * ROUND, size * between(rnd, from, to))
      return [x, y, size * between(rnd, 0.03, 0.08), rnd() * 3]
    })
  const strays = scattered(whole(rnd, 3, 4), 1.02, 1.3)
  const gaps = scattered(whole(rnd, 2, 5), 0.35, 0.85)
  const draw = (shape: Shape) => {
    shape.polygon(rim.map(([x, y]) => [x, y] as const))
    for (const [x, y, lobe, angle] of rim) {
      shape.ellipse(x, y, lobe, lobe)
      for (const [aside, far, part] of RIM_LOBES) {
        shape.ellipse(
          x + Math.cos(angle + aside) * lobe * far,
          y + Math.sin(angle + aside) * lobe * far,
          lobe * part * 1.5,
          lobe * part * 0.8,
          angle + aside
        )
      }
    }
    for (const stray of strays) drawLeaf(shape, stray)
    for (const gap of gaps) drawLeaf(shape, gap, 0)
  }
  return [
    draw,
    boxAround(
      rim.map(([x, y]) => [x, y] as const),
      size * 0.55
    ),
  ]
}

export function paintClump(
  sheet: Sheet,
  rnd: Chance,
  leaf: () => Pigment,
  [x, y]: readonly [x: number, y: number],
  size: number,
  wash: Wash
) {
  const [draw, box] = clump(rnd, x, y, size)
  sheet.wash(draw, box, leaf(), leaf(), rnd, wash)
}
