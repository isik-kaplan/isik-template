import { type Joint, type Point, type Shape, boxAround } from '@/lib/paint/Shape'
import { Sheet } from '@/lib/paint/Sheet'
import { type Chance, between, chance, seedOf } from '@/lib/paint/chance'
import { upTo } from '@/lib/paint/counting'
import { fallenLeaf, paintClump } from '@/lib/paint/leaves'
import { type Palette, type Pigment, type SeasonChoice, blend, paletteOf } from '@/lib/paint/seasons'

/** One picture of a page's paint. */
export type Piece = { width: number; height: number; paint: (sheet: Sheet, rnd: Chance, palette: Palette) => void }

const UNIT = 0.8

function drop(sheet: Sheet, rnd: Chance, leaf: () => Pigment, [x, y]: Point, size: number, strength: number) {
  const tall = size * between(rnd, 0.88, 1.08)
  const aside = [x + size * (rnd() - 0.5), y + size * (rnd() - 0.5), rnd() * 3] as const
  sheet.wash(
    (shape) => {
      shape.ellipse(x, y, size, tall)
      // A large drop ran a little.
      if (size > 6) shape.ellipse(aside[0], aside[1], size * 0.8, size * 0.7, aside[2])
    },
    boxAround([[x, y]], size * 1.6),
    leaf(),
    leaf(),
    rnd,
    { strength, rag: Math.min(3, size * 0.12), lift: 0.2 }
  )
}

/** A flick of the brush: large drops near where it lands, small ones flung on. */
function flick(sheet: Sheet, rnd: Chance, leaf: () => Pigment, [x, y]: Point, reach: number) {
  const aim = rnd() * 6.3
  for (const _ of upTo(26)) {
    const far = rnd() ** 1.6
    const angle = aim + (rnd() - 0.5) * 1.5
    const size = rnd() < 0.16 ? between(rnd, 5, 14) : between(rnd, 0.9, 3.5)
    const at = [x + Math.cos(angle) * far * reach, y + Math.sin(angle) * far * reach] as const
    drop(sheet, rnd, leaf, at, size * (1 - far * 0.45), between(rnd, 0.55, 1.15))
  }
}

/** Where a branch splits: into shoots off a branch's 3rd, 5th, 7th and last joint, off a shoot's 4th and 7th. */
const SHOOTS = [[3, 5, 7, 8], [4, 7], []] as const

/** A branch in leaf reaching in from the sheet's right edge: along its top, or, `low`, along its bottom. */
function branch(sheet: Sheet, rnd: Chance, { wood, leaf }: Palette, size: number, low: boolean) {
  // Grown from the top, then turned over.
  const turned = (y: number) => (low ? sheet.height - y : y)
  const limbs: Joint[][] = []
  const ends: Point[][] = [[], [], []]
  function limb(fromX: number, fromY: number, aim: number, length: number, width: number, level: 0 | 1 | 2) {
    let [x, y, angle] = [fromX, fromY, aim]
    const bend = (rnd() - 0.5) * (level === 0 ? 0.16 : 0.5)
    const joints: Joint[] = [[x, y, width]]
    for (const i of upTo(8)) {
      angle += bend / 8 + (rnd() - 0.5) * 0.12
      x += (Math.cos(angle) * length) / 8
      y += (Math.sin(angle) * length) / 8
      joints.push([x, y, width * (1 - (0.55 * (i + 1)) / 8)])
    }
    limbs.push(joints.map(([a, b, thick]) => [a, turned(b), Math.max(1.3, thick)]))
    ends[level].push([x, turned(y)])
    for (const i of SHOOTS[level]) {
      const [startX, startY, startWidth] = joints[i]
      const turn = (i % 2 === 0 ? 1 : -1) * between(rnd, 0.35, 0.8)
      limb(startX, startY, angle + turn, length * between(rnd, 0.4, 0.54), startWidth * 0.7, (level + 1) as 1 | 2)
    }
  }
  limb(sheet.width + 12, between(rnd, -6, 2), Math.PI - between(rnd, 0.1, 0.2), size * 1.45, size * 0.05, 0)

  for (const end of ends[1]) {
    paintClump(sheet, rnd, leaf, end, size * between(rnd, 0.13, 0.18), { strength: 0.6, lift: 0.6 })
  }
  sheet.wash(
    (shape) => {
      for (const joints of limbs) shape.limb(joints)
    },
    boxAround(limbs.flat(), 12),
    wood,
    blend(wood, leaf(), 0.3),
    rnd,
    { strength: 0.85, pool: 0.5, rag: 0.5, lift: 0.35 }
  )
  for (const end of ends[2]) {
    paintClump(sheet, rnd, leaf, end, size * between(rnd, 0.055, 0.105), { strength: 0.95, lift: 0.6 })
  }
  for (const _ of upTo(5)) {
    const x = sheet.width - size * between(rnd, 0.1, 1.2)
    fallenLeaf(sheet, rnd, leaf, [x, turned(size * between(rnd, 0.5, 1.1)), between(rnd, 2.5, 4.5), rnd() * 3], 1)
  }
}

/** The pieces a page is painted with. Each is drawn for the right side, and mirrored where it lies on the left. */
export const PIECES = {
  /** A branch hanging in at the top, and a flick beside it. */
  hanging: {
    width: 440,
    height: 260,
    paint: (sheet, rnd, palette) => {
      branch(sheet, rnd, palette, 128, false)
      flick(sheet, rnd, palette.leaf, [between(rnd, 60, 130), between(rnd, 50, 100)], 120)
    },
  },
  /** The flick alone, where the top of a page has its buttons. */
  flick: {
    width: 440,
    height: 260,
    paint: (sheet, rnd, { leaf }) => flick(sheet, rnd, leaf, [between(rnd, 120, 260), between(rnd, 50, 100)], 150),
  },
  /** The large branch along the bottom. */
  rising: {
    width: 480,
    height: 320,
    paint: (sheet, rnd, palette) => {
      branch(sheet, rnd, palette, between(rnd, 175, 210), true)
      flick(sheet, rnd, palette.leaf, [between(rnd, 60, 160), between(rnd, 200, 270)], 150)
    },
  },
  /** A smaller one across from it. */
  across: {
    width: 440,
    height: 260,
    paint: (sheet, rnd, palette) => {
      branch(sheet, rnd, palette, between(rnd, 120, 160), true)
      flick(sheet, rnd, palette.leaf, [between(rnd, 330, 400), between(rnd, 60, 120)], 120)
    },
  },
  /** A pale cloud of color in the top corner. */
  wash: {
    width: 440,
    height: 260,
    paint: (sheet, rnd, { leaf }) => {
      const x = sheet.width - between(rnd, 20, 80)
      const y = between(rnd, 6, 36)
      for (const [size, strength] of [
        [210, 0.2],
        [150, 0.24],
        [90, 0.3],
      ] as const) {
        const cx = x + (rnd() - 0.5) * 90
        const cy = y + (rnd() - 0.5) * 50
        const lobes = Array.from({ length: 12 }, () => ({ angle: rnd() * 6.3, part: between(rnd, 0.2, 0.45) }))
        sheet.wash(
          (shape) => {
            shape.ellipse(cx, cy, size, size * 0.62)
            for (const { angle, part } of lobes) {
              shape.ellipse(
                cx + Math.cos(angle) * size * 0.8,
                cy + Math.sin(angle) * size * 0.5,
                size * part,
                size * part * 0.7
              )
            }
          },
          boxAround([[cx, cy]], size * 1.4),
          leaf(),
          leaf(),
          rnd,
          { strength, rag: 14, lift: 0.25 }
        )
      }
    },
  },
  /** Behind the sidebar's current page. */
  row: {
    width: 240,
    height: 44,
    paint: (sheet, rnd, { leaf }) => bristles(sheet, rnd, leaf, 31, 9, { strength: 0.34, rag: 2, pool: 0.7 }),
  },
  /** Under a page's title. */
  underline: {
    width: 200,
    height: 14,
    paint: (sheet, rnd, { leaf }) => bristles(sheet, rnd, leaf, 7, 4, { strength: 0.8, rag: 1.4 }),
  },
  /** Behind the person's picture or initials. */
  blot: {
    width: 48,
    height: 48,
    paint: (sheet, rnd, { leaf }) => {
      const drops = [
        [22, 24, 17],
        [27, 22, 16],
        [25, 28, 16],
      ].map(([x, y, size]) => [x + rnd() * 2, y + rnd() * 2, size] as const)
      sheet.wash(
        (shape) => {
          for (const [x, y, size] of drops) shape.ellipse(x, y, size, size * 0.92)
        },
        [0, 0, 48, 48],
        leaf(),
        leaf(),
        rnd,
        { strength: 0.6, rag: 3 }
      )
    },
  },
} as const satisfies Record<string, Piece>

export type PieceName = keyof typeof PIECES

/** A dry brush drawn once across the sheet, each of its `many` bristles leaving a track of its own. */
function bristles(
  sheet: Sheet,
  rnd: Chance,
  leaf: () => Pigment,
  thick: number,
  many: number,
  wash: Parameters<Sheet['wash']>[5]
) {
  const { width, height } = sheet
  const tracks = Array.from({ length: many }, (_, i): Joint[] => {
    const y = height / 2 + (i / (many - 1) - 0.5) * thick
    const from = 5 + rnd() * thick * 0.7
    const to = width - 6 - rnd() ** 2 * width * 0.16
    const bow = (rnd() - 0.5) * 2
    const each = thick / many
    return [
      [from, y + bow, each * 1.5],
      [(from + to) / 2, y - bow, each * 1.9],
      [to, y + bow, each * 0.9],
    ]
  })
  sheet.wash(
    (shape: Shape) => {
      for (const track of tracks) shape.limb(track)
    },
    [0, 0, width, height],
    leaf(),
    leaf(),
    rnd,
    wash
  )
}

/** The pixels of one piece: a seed always paints the same one, and its pieces share their colors. */
export function paintPiece(name: PieceName, seed: string, season: SeasonChoice): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, paint }: Piece = PIECES[name]
  const sheet = new Sheet(width, height, UNIT)
  paint(sheet, chance(seedOf(`${name} of ${seed}`)), paletteOf(seed, season, chance(seedOf(seed))))
  return sheet.pixels()
}
