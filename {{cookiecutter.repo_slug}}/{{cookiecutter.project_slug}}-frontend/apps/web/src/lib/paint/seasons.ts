import { type Chance, chance, oneOf, seedOf } from '@/lib/paint/chance'

/** How much red, green and blue a pigment takes out of the light. */
export type Pigment = readonly [number, number, number]

const COLORS = {
  mist: '#a9bfcd',
  blue: '#7d9cb6',
  indigo: '#566f8d',
  mauve: '#b59cab',
  plum: '#7d5a70',
  blush: '#ecb79c',
  coral: '#e28757',
  rust: '#b04a1a',
  brick: '#8d3216',
  gold: '#e7a52c',
  straw: '#efd789',
  amber: '#da8224',
  olive: '#9c8f34',
  slate: '#7f858d',
  bark: '#8a4a28',
  umber: '#6b3520',
  petal: '#f1b9c3',
  rose: '#d77a92',
  lime: '#bcc65b',
  leaf: '#7f9f42',
  moss: '#53762f',
  pine: '#2f5a45',
  sky: '#a8cbd3',
  ice: '#c4d3dd',
  sand: '#d8c39c',
} as const

type Color = keyof typeof COLORS

export function pigment(color: Color): Pigment {
  const [red, green, blue] = [1, 3, 5].map((at) => -Math.log(parseInt(COLORS[color].slice(at, at + 2), 16) / 255))
  return [red, green, blue]
}

export type Look = { leaves: readonly Color[]; wood: Color; ground: readonly [Color, Color] }

/** What each season may look like: its leaves, its wood, and the soil and grass under a tree. */
export const SEASONS = {
  autumn: [
    { leaves: ['gold', 'gold', 'amber', 'coral', 'rust', 'straw', 'brick'], wood: 'umber', ground: ['olive', 'sand'] },
    { leaves: ['blush', 'coral', 'coral', 'rust', 'olive'], wood: 'bark', ground: ['sand', 'olive'] },
    { leaves: ['straw', 'straw', 'gold', 'olive', 'coral'], wood: 'bark', ground: ['olive', 'straw'] },
  ],
  spring: [
    { leaves: ['petal', 'rose', 'petal', 'blush'], wood: 'plum', ground: ['lime', 'leaf'] },
    { leaves: ['lime', 'straw', 'leaf', 'lime'], wood: 'bark', ground: ['leaf', 'lime'] },
    { leaves: ['petal', 'mauve', 'petal', 'ice'], wood: 'plum', ground: ['lime', 'sky'] },
  ],
  summer: [
    { leaves: ['leaf', 'moss', 'lime', 'olive', 'leaf'], wood: 'umber', ground: ['leaf', 'olive'] },
    { leaves: ['lime', 'straw', 'leaf'], wood: 'bark', ground: ['lime', 'leaf'] },
    { leaves: ['pine', 'moss', 'leaf', 'sky'], wood: 'umber', ground: ['moss', 'lime'] },
  ],
  dusk: [
    { leaves: ['mist', 'blue', 'mist', 'indigo'], wood: 'indigo', ground: ['mist', 'slate'] },
    { leaves: ['mauve', 'mauve', 'plum', 'mist'], wood: 'plum', ground: ['mauve', 'mist'] },
    { leaves: ['blush', 'mauve', 'blue', 'mist'], wood: 'plum', ground: ['mist', 'mauve'] },
  ],
} as const satisfies Record<string, readonly Look[]>

export type SeasonName = keyof typeof SEASONS

export const SEASON_NAMES = Object.keys(SEASONS) as SeasonName[]

/** `RANDOM` lets the seed pick, as `TreeType.RANDOM` does for a drawn tree. */
export const Season = {
  AUTUMN: 'autumn',
  SPRING: 'spring',
  SUMMER: 'summer',
  DUSK: 'dusk',
  RANDOM: 'random',
} as const

export type SeasonChoice = (typeof Season)[keyof typeof Season]

export type Palette = { wood: Pigment; soil: Pigment; grass: Pigment; firstLeaf: Pigment; leaf: () => Pigment }

/** What a picture of `seed` is painted with. */
export function paletteOf(seed: string, season: SeasonChoice, rnd: Chance): Palette {
  const name = season === Season.RANDOM ? oneOf(chance(seedOf(`season of ${seed}`)), SEASON_NAMES) : season
  const look: Look = oneOf<Look>(rnd, SEASONS[name])
  return {
    wood: pigment(look.wood),
    soil: pigment(look.ground[0]),
    grass: pigment(look.ground[1]),
    firstLeaf: pigment(look.leaves[0]),
    leaf: () => pigment(oneOf(rnd, look.leaves)),
  }
}

export const blend = (a: Pigment, b: Pigment, share: number): Pigment => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
]
