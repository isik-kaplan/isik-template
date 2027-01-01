import { type Joint, type Shape, boxAround } from '@/lib/paint/Shape'
import { Sheet } from '@/lib/paint/Sheet'
import { type Chance, between, chance, oneOf, seedOf, shuffled, whole } from '@/lib/paint/chance'
import { upTo } from '@/lib/paint/counting'
import { type Leaf, fallenLeaf, paintClump } from '@/lib/paint/leaves'
import { type SeasonChoice, blend, paletteOf } from '@/lib/paint/seasons'

const STEPS = 9

type End = { x: number; y: number; level: number }

/** The wood of a tree standing at (x, y): its limbs, and where the boughs, branches and twigs among them end. */
function grow(rnd: Chance, x: number, y: number, height: number, widest: number): { limbs: Joint[][]; ends: End[] } {
  const limbs: Joint[][] = []
  const ends: End[] = []

  // Level 0 is the trunk, 4 a twig.
  function limb(fromX: number, fromY: number, aim: number, length: number, width: number, level: number) {
    const trunk = level === 0
    const taper = trunk ? 0.7 : 0.55
    const curl = (rnd() - 0.5) * 0.7 - aim * 0.22
    let [atX, atY, angle] = [fromX, fromY, aim]
    const joints: Joint[] = [[atX, atY, width * (trunk ? 1.55 : 1)]]
    for (const at of upTo(STEPS)) {
      const i = at + 1
      angle += curl / STEPS + (rnd() - 0.5) * 0.09
      atX += (Math.sin(angle) * length) / STEPS
      atY -= (Math.cos(angle) * length) / STEPS
      // The trunk flares at its foot.
      const flare = trunk ? 1 + 0.55 * (1 - i / STEPS) ** 5 : 1
      joints.push([atX, atY, width * (1 - ((1 - taper) * i) / STEPS) * flare])
    }
    limbs.push(joints)
    if (trunk) {
      const many = whole(rnd, 5, 2)
      for (const i of upTo(many)) {
        const side = (i / (many - 1) - 0.5) * 2
        const out = Math.abs(side)
        const [startX, startY] = joints[Math.round(STEPS - out * 2.6)]
        const spread = side * between(rnd, 1.02, 1.18) + (rnd() - 0.5) * 0.14
        const far = height * (0.33 - out * 0.05) * between(rnd, 0.85, 1.15)
        limb(startX, startY, spread, far, width * (0.54 - out * 0.14), 1)
      }
      return
    }
    ends.push({ x: atX, y: atY, level })
    if (level === 4 || (level === 3 && rnd() < 0.55)) return
    const many = rnd() < 0.3 ? 3 : 2
    const first = rnd() < 0.5 ? 1 : -1
    for (const i of upTo(many)) {
      const [startX, startY, startWidth] = joints[i === 0 ? STEPS : whole(rnd, 5, 3)]
      const turn = (i % 2 === 0 ? first : -first) * between(rnd, 0.24, 0.6)
      limb(startX, startY, angle + turn, length * between(rnd, 0.6, 0.8), startWidth * 0.74, level + 1)
    }
  }
  limb(x, y, (rnd() - 0.5) * 0.08, height * 0.46, height * 0.07, 0)

  // Leaves reach past the wood, so the wood stays that much inside the size asked for.
  const all = limbs.flat()
  const up = (height * 0.88) / (y - Math.min(...all.map(([, each]) => each)))
  const out = Math.min(up * 1.1, (widest * 0.36) / Math.max(...all.map(([each]) => Math.abs(each - x))))
  const fitX = (each: number) => x + (each - x) * out
  const fitY = (each: number) => y + (each - y) * up
  const fitted = limbs.map((joints) => joints.map(([a, b, width]): Joint => [fitX(a), fitY(b), width]))

  const roots = whole(rnd, 5, 2)
  for (const i of upTo(roots)) {
    const side = (i / (roots - 1) - 0.5) * 2
    const far = height * (0.05 + Math.abs(side) * 0.055) * between(rnd, 0.8, 1.3)
    const width = height * 0.024
    fitted.push([
      [x + side * height * 0.028, y - height * 0.03, width * 1.5],
      [x + side * (height * 0.036 + far * 0.45), y - height * 0.004 + rnd() * height * 0.006, width],
      [x + side * (height * 0.036 + far), y + height * (0.006 + (1 - Math.abs(side)) * 0.016), width * 0.3],
    ])
  }
  return { limbs: fitted, ends: ends.map((end) => ({ ...end, x: fitX(end.x), y: fitY(end.y) })) }
}

export type TreePicture = { seed: string; season: SeasonChoice; width: number; height: number }

/** The pixels of a whole tree, from its roots to its crown: a seed always paints the same one. */
export function paintTree({ seed, season, width, height }: TreePicture): Uint8ClampedArray<ArrayBuffer> {
  const rnd = chance(seedOf(seed))
  const { wood, soil, grass, firstLeaf, leaf } = paletteOf(seed, season, rnd)
  const unit = height / 800
  const sheet = new Sheet(width, height, unit)
  const x = width / 2
  const y = height * 0.915
  const tall = height * 0.9
  const { limbs, ends } = grow(rnd, x, y, tall, width)

  // The ground, and the shade under the tree.
  const patch = (cx: number, cy: number, across: number, down: number) => (shape: Shape) => {
    shape.ellipse(cx, cy, across, down)
    for (const _ of upTo(9)) {
      const angle = rnd() * 6.3
      shape.ellipse(
        cx + Math.cos(angle) * across * 0.85,
        cy + Math.sin(angle) * down * 0.7,
        across * between(rnd, 0.12, 0.28),
        down * between(rnd, 0.3, 0.6)
      )
    }
  }
  const ground = { x, y: y + tall * 0.02, across: width * 0.37, down: tall * 0.03 }
  const shade = { x: x + tall * 0.03, y: y + tall * 0.014, across: width * 0.2, down: tall * 0.016 }
  const around = ({ x: cx, y: cy, across, down }: typeof ground) =>
    [cx - across * 1.2, cy - down * 1.7, cx + across * 1.2, cy + down * 1.7] as const
  sheet.wash(patch(ground.x, ground.y, ground.across, ground.down), around(ground), grass, soil, rnd, {
    strength: 0.5,
    rag: 7,
  })
  sheet.wash(patch(shade.x, shade.y, shade.across, shade.down), around(shade), soil, wood, rnd, {
    strength: 0.7,
    rag: 6,
    lift: 0.3,
  })

  // Leaves behind the wood, the largest and palest first; the wood; then a few leaves in front of it.
  const foliage = (end: End, size: number, strength: number, lift: number) =>
    paintClump(sheet, rnd, leaf, [end.x + (rnd() - 0.5) * size * 0.4, end.y - size * 0.2], size, { strength, lift })
  const at = (level: number) =>
    shuffled(
      rnd,
      ends.filter((end) => end.level === level)
    )
  for (const end of at(1)) foliage(end, tall * between(rnd, 0.16, 0.21), 0.5, 0.5)
  for (const end of at(2)) foliage(end, tall * between(rnd, 0.1, 0.165), 0.75, 0.66)
  for (const end of at(3).filter(() => rnd() < 0.6)) foliage(end, tall * between(rnd, 0.07, 0.115), 0.95, 0.6)
  sheet.wash(
    (shape) => {
      for (const joints of limbs) shape.limb(joints.map(([a, b, thick]) => [a, b, Math.max(unit * 1.6, thick)]))
    },
    boxAround(limbs.flat(), tall * 0.06),
    wood,
    blend(wood, firstLeaf, 0.55),
    rnd,
    { strength: 0.85, lift: 0.35, pool: 0.55, rag: 0.6 }
  )
  const crown = Math.min(...ends.map((end) => end.y)) + tall * 0.3
  const inFront = ends.filter((end) => end.level > 2 && rnd() < (end.y < crown ? 0.3 : 0.13))
  for (const end of inFront) foliage(end, tall * between(rnd, 0.05, 0.1), 1.1, 0.55)

  for (const _ of upTo(9)) {
    const tuftX = x + (rnd() - 0.5) * width * 0.62
    const tuftY = y + tall * between(rnd, 0.012, 0.042)
    const blades = Array.from({ length: whole(rnd, 4, 4) }, () => ({
      lean: tall * (rnd() - 0.5) * 0.9,
      far: tall * between(rnd, 0.014, 0.04),
    }))
    sheet.wash(
      (shape) => {
        for (const { lean, far } of blades) {
          shape.limb([
            [tuftX + lean * 0.012, tuftY, unit * 3],
            [tuftX + lean * 0.02, tuftY - far * 0.6, unit * 2.2],
            [tuftX + lean * 0.045, tuftY - far, unit * 0.9],
          ])
        }
      },
      boxAround([[tuftX, tuftY]], tall * 0.06),
      grass,
      soil,
      rnd,
      { strength: 1.25, rag: 0.4 }
    )
  }
  for (const _ of upTo(14)) {
    const angle = rnd() * 6.3
    const far = Math.sqrt(rnd())
    const down: Leaf = [
      x + Math.cos(angle) * far * width * 0.36,
      y + tall * 0.02 + Math.sin(angle) * far * tall * 0.032,
      tall * between(rnd, 0.004, 0.01),
      rnd() * 3,
    ]
    fallenLeaf(sheet, rnd, leaf, down, 1.2)
  }
  // Splashes round the crown.
  for (const _ of upTo(12)) {
    const end = oneOf(rnd, ends)
    const angle = -rnd() * Math.PI
    const far = tall * between(rnd, 0.1, 0.22)
    const big = rnd() < 0.22
    const size = tall * (big ? between(rnd, 0.008, 0.016) : between(rnd, 0.002, 0.006))
    const dropX = end.x + Math.cos(angle) * far
    const dropY = end.y + Math.sin(angle) * far * 0.8
    sheet.wash(
      (shape) => shape.ellipse(dropX, dropY, size, size * 0.94),
      boxAround([[dropX, dropY]], size),
      leaf(),
      leaf(),
      rnd,
      { strength: big ? 0.9 : 1.4, rag: 0.4, lift: 0.3 }
    )
  }
  return sheet.pixels()
}
