import { Shape, boxAround } from '@/lib/paint/Shape'
import { Sheet } from '@/lib/paint/Sheet'
import { between, chance, oneOf, seedOf, shuffled, whole } from '@/lib/paint/chance'
import { upTo, within } from '@/lib/paint/counting'
import { ALL, TILE, WRAP, grain } from '@/lib/paint/grain'
import { PIECES, type PieceName, paintPiece } from '@/lib/paint/page'
import { SEASONS, SEASON_NAMES, Season, type SeasonChoice, blend, paletteOf, pigment } from '@/lib/paint/seasons'
import { paintTree } from '@/lib/paint/tree'

import { fingerprint } from '../../support/fingerprint'
import { describe, expect, it } from 'vitest'

// The tuned numbers nothing else reads. When a fingerprint changes the picture changed: look at it, then record the
// new one.
const TREES: [seed: string, season: SeasonChoice, shape: string][] = [
  ['/no-such-page', Season.AUTUMN, '3dc128d5'],
  ['/gone', Season.SPRING, '3c2488d7'],
  ['', Season.SUMMER, '76907a3a'],
  ['/people/12', Season.DUSK, 'f8a58850'],
  ['/people/13', Season.RANDOM, '0ac53f9c'],
]

const PAINTED: Record<PieceName, [details: string, people: string, tokens: string]> = {
  hanging: ['9e3da393', 'fa3ffc87', 'c2a0818b'],
  flick: ['a9e3c98d', 'd85b7a7f', '5f2d2644'],
  rising: ['12c14d7b', '2a0bbc48', '32167318'],
  across: ['1b72b9d4', '1ef4c365', '9b1a4205'],
  wash: ['3f22e378', '39766544', '0abd9789'],
  row: ['cdbc54ab', '3ee10bee', '7879d540'],
  underline: ['1f7c5dc0', '97704786', '7b1d100b'],
  blot: ['b584eef6', '3d210937', 'd320d229'],
}

const alphas = (pixels: Uint8ClampedArray) => pixels.filter((_, i) => i % 4 === 3)

describe('counting', () => {
  it('goes up to a number, and along a side from one end of it to the other at most', () => {
    expect([...upTo(3)]).toEqual([0, 1, 2])
    expect(within(1.2, 4.9, 10)).toEqual([2, 3, 4])
    expect(within(1, 4, 10)).toEqual([1, 2, 3, 4])
    expect(within(-3, 9, 4)).toEqual([0, 1, 2, 3])
    expect([within(6, 9, 4), within(-4, -2, 4)]).toEqual([[], []])
  })
})

describe('chance', () => {
  it('repeats itself for a seed, and differs from the next one', () => {
    const numbers = (seed: number) => Array.from({ length: 3 }, chance(seed))

    expect(numbers(7)).toEqual(numbers(7))
    expect(numbers(7)).not.toEqual(numbers(8))
    expect(numbers(7).map((number) => number.toFixed(6))).toEqual(['0.011705', '0.061958', '0.976908'])
    expect(seedOf('/profile')).toBe(903050083)
    expect(seedOf('')).toBe(2166136261)
  })

  it('stays inside what is asked of it', () => {
    const lowest = () => 0
    const highest = () => 0.999999
    expect([between(lowest, 2, 6), between(() => 0.5, 2, 6)]).toEqual([2, 4])
    expect([whole(lowest, 5, 3), whole(highest, 5, 3)]).toEqual([5, 7])
    expect([oneOf(lowest, ['a', 'b', 'c']), oneOf(highest, ['a', 'b', 'c'])]).toEqual(['a', 'c'])
  })

  it('shuffles by the numbers it draws', () => {
    const drawn = [0.9, 0.1, 0.5]
    expect(shuffled(() => drawn.shift()!, ['a', 'b', 'c'])).toEqual(['b', 'c', 'a'])
  })
})

describe('the grain', () => {
  it('is made once, runs from 0 to 1, and is the one the pictures were tuned on', () => {
    const made = grain()

    expect(grain()).toBe(made)
    expect([WRAP, ALL]).toEqual([511, TILE * TILE - 1])
    for (const tile of [made.cloud, made.rag, made.tooth]) {
      expect(tile).toHaveLength(TILE * TILE)
      expect([tile.reduce((a, b) => Math.min(a, b)), tile.reduce((a, b) => Math.max(a, b))]).toEqual([0, 1])
    }
    expect([made.cloud, made.rag, made.tooth].map(fingerprint)).toEqual(['cc580509', '7aa62b44', 'a306e0c8'])
  })
})

describe('the seasons', () => {
  it('have a name each in Season, besides the random one', () => {
    expect(Object.values(Season)).toEqual([...SEASON_NAMES, 'random'])
  })

  it('are made of pigments that take light away', () => {
    expect(pigment('bark').map((value) => value.toFixed(4))).toEqual(['0.6140', '1.2372', '1.8524'])
    expect(blend([0, 1, 2], [1, 3, 6], 0.5)).toEqual([0.5, 2, 4])
  })

  it('give a picture one of their looks, and leaves of that look alone', () => {
    for (const season of SEASON_NAMES) {
      const { wood, soil, grass, firstLeaf, leaf } = paletteOf('x', season, chance(3))
      const given = String([firstLeaf, wood, soil, grass])
      const look = SEASONS[season].find(
        (each) => String([each.leaves[0], each.wood, ...each.ground].map(pigment)) === given
      )!
      expect(look).toBeDefined()
      const leaves = look.leaves.map((color) => String(pigment(color)))
      for (let i = 0; i < 20; i++) expect(leaves).toContain(String(leaf()))
    }
  })

  it('are picked by the seed alone when it is a random one, and every one of them is', () => {
    const wood = (seed: string) => String(paletteOf(seed, Season.RANDOM, () => 0).firstLeaf)
    const first = SEASON_NAMES.map((name) => String(pigment(SEASONS[name][0].leaves[0])))

    expect(wood('/a')).toBe(wood('/a'))
    expect(new Set(Array.from({ length: 40 }, (_, i) => wood(`/${i}`)))).toEqual(new Set(first))
  })
})

describe('a shape', () => {
  const rows = ({ on, width, height }: Shape) =>
    Array.from({ length: height }, (_, y) =>
      Array.from(on.subarray(y * width, (y + 1) * width), (v) => (v ? '#' : '.')).join('')
    )

  it('covers what is inside an ellipse, turned or not, cut off at its own edges, and a hole takes it away', () => {
    const shape = new Shape(10, 20, 7, 5)
    shape.ellipse(13, 22, 3, 1)
    expect(rows(shape)).toEqual(['.......', '...#...', '#######', '...#...', '.......'])
    shape.ellipse(13, 22, 1, 1, 0, 0)
    expect(rows(shape)).toEqual(['.......', '.......', '##...##', '.......', '.......'])

    const turned = new Shape(0, 0, 5, 5)
    turned.ellipse(2, 2, 2, 0.5, Math.PI / 4)
    expect(rows(turned)).toEqual(['.....', '.#...', '..#..', '...#.', '.....'])

    const cut = new Shape(0, 0, 3, 3)
    cut.ellipse(0, 0, 1, 1)
    cut.ellipse(2, 2, 1, 1)
    expect(rows(cut)).toEqual(['##.', '#.#', '.##'])
  })

  it('fills a polygon between its crossings, notches left out', () => {
    const shape = new Shape(1, 1, 7, 4)
    shape.polygon([
      [1, 1],
      [3, 1],
      [3, 3],
      [5, 3],
      [5, 1],
      [7, 1],
      [7, 4],
      [1, 4],
    ])
    expect(rows(shape)).toEqual(['###.###', '###.###', '#######', '.......'])

    const cut = new Shape(0, 0, 3, 2)
    cut.polygon([
      [-5, -5],
      [9, -5],
      [9, 9],
      [-5, 9],
    ])
    expect(rows(cut)).toEqual(['###', '###'])
  })

  it('draws a limb as wide as each joint says, round at its end', () => {
    const shape = new Shape(0, 0, 9, 5)
    shape.limb([
      [1, 2, 4],
      [6, 2, 2],
    ])
    expect(rows(shape)).toEqual(['.#.......', '.######..', '.#######.', '.######..', '.........'])
  })

  it('has a box around its points, with room', () => {
    expect(boxAround([[3, 9], [1, 12], [5, 10]], 2)).toEqual([-1, 7, 7, 14]) // prettier-ignore
  })
})

describe('a sheet', () => {
  const plum = pigment('plum')
  const square = (shape: Shape) => shape.polygon([[10, 10], [30, 10], [30, 30], [10, 30]]) // prettier-ignore

  it('is see-through where nothing was painted, and takes no wash laid beside it', () => {
    const sheet = new Sheet(40, 40, 1)
    sheet.wash(square, [60, 10, 90, 30], plum, plum, chance(1), {})
    sheet.wash(square, [10, 60, 30, 90], plum, plum, chance(1), {})
    sheet.wash(square, [-90, 10, -60, 30], plum, plum, chance(1), {})
    expect(sheet.pixels().some((value) => value > 0)).toBe(false)

    // Only its edge is on the sheet.
    sheet.wash((shape) => shape.polygon([[30, 0], [60, 0], [60, 40], [30, 40]]), [45, 10, 60, 30], plum, plum, chance(1), {}) // prettier-ignore
    expect(alphas(sheet.pixels()).findLastIndex((value) => value > 0) % 40).toBe(39)
    const below = new Sheet(40, 40, 1)
    below.wash((shape) => shape.polygon([[0, 30], [40, 30], [40, 60], [0, 60]]), [10, 45, 30, 60], plum, plum, chance(1), {}) // prettier-ignore
    expect(alphas(below.pixels()).findIndex((value) => value > 0)).toBeGreaterThanOrEqual(39 * 40)

    sheet.wash(square, [10, 10, 30, 30], plum, plum, chance(1), { rag: 0 })
    const alpha = alphas(sheet.pixels())
    expect(alpha[0]).toBe(0)
    expect(alpha[20 * 40 + 20]).toBeGreaterThan(100)
  })

  it('washes as it was tuned to, left to itself and told how', () => {
    const washed = (wash: Parameters<Sheet['wash']>[5], unit = 1) => {
      const sheet = new Sheet(40, 40, unit)
      sheet.wash(square, [10, 10, 30, 30], plum, pigment('lime'), chance(1), wash)
      sheet.wash(square, [10, 10, 30, 30], pigment('gold'), plum, chance(2), wash)
      return fingerprint(sheet.pixels())
    }
    expect([washed({}), washed({ strength: 1, lift: 0.5, pool: 1, rag: 4 })]).toEqual(['c1540cc5', 'c1540cc5'])
    expect(washed({ strength: 0.4, lift: 0.1, pool: 0.2, rag: 9 }, 0.3)).toBe('fbddd86a')
  })
})

describe('the pictures', () => {
  it.each(TREES)('tree %j in %s', (seed, season, shape) => {
    expect(fingerprint(paintTree({ seed, season, width: 130, height: 150 }))).toBe(shape)
  })

  it.each(Object.entries(PAINTED) as [PieceName, string[]][])('%s', (name, shapes) => {
    const pictures = [
      paintPiece(name, '/profile/details', Season.AUTUMN),
      paintPiece(name, '/people', Season.DUSK),
      paintPiece(name, '/profile/tokens', Season.RANDOM),
    ]
    for (const pixels of pictures) expect(pixels).toHaveLength(PIECES[name].width * PIECES[name].height * 4)
    expect(pictures.map(fingerprint)).toEqual(shapes)
  })

  it('tree on a wide sheet, no wider for it than a tenth over its height', () => {
    expect(fingerprint(paintTree({ seed: '/wide', season: Season.AUTUMN, width: 260, height: 110 }))).toBe('dd026e8f')
  })

  it('are one picture a seed, whatever was painted before', () => {
    const tree = () => fingerprint(paintTree({ seed: 'x', season: Season.RANDOM, width: 60, height: 70 }))
    const before = tree()
    paintPiece('blot', 'y', Season.DUSK)
    expect(tree()).toBe(before)
    expect(fingerprint(paintPiece('blot', 'x', Season.DUSK))).not.toBe(
      fingerprint(paintPiece('blot', 'y', Season.DUSK))
    )
  })
})
