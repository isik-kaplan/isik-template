// The growth rules, and the generator that turns one into geometry.
//
// Ported from a design exploration rather than invented here: the numbers are the ones that were
// drawn and chosen, so they are kept exactly as they were tuned. What changed on the way in is the
// palette - the original was authored against a dark-first system that is not this one, so nothing
// here names a color. The component decides that from this project's own tokens.

export type LeafShape = 'ellipse' | 'dot' | 'cloud' | 'blossom' | 'needle' | 'none'

// Which of the two line weights a tree draws in. `line` is the one that reads as drawn rather than
// grown - it carries the accent itself, since it has no foliage to carry it.
export type TreeTone = 'branch' | 'muted' | 'line' | 'pale'

export type TreeRule = {
  readonly name: string
  /** What the shape is doing, for anyone choosing between them. */
  readonly note: string
  /**
   * The individual this rule was tuned on, and what `treeGeometry` grows when asked for no other.
   * It is a default rather than the only one: every draw the generator makes is bounded by the rule
   * around it, so any seed grows a different tree of the same species.
   */
  readonly seed: number
  readonly depth: number
  readonly len: number
  readonly ratio: number
  readonly spread: number
  readonly jitter: number
  readonly branch: number
  readonly extra: number
  readonly bend: number
  readonly grav: number
  readonly lean: number
  readonly w: number
  readonly taper: number
  readonly leaf: LeafShape
  readonly ls: number
  readonly tone: TreeTone
}

export const TREES = {
  oak: {
    name: 'Oak',
    note: 'broad, heavy fork',
    seed: 11,
    depth: 4,
    len: 62,
    ratio: 0.74,
    spread: 0.62,
    jitter: 0.3,
    branch: 2,
    extra: 0.35,
    bend: 0.3,
    grav: 0,
    lean: 0,
    w: 8,
    taper: 0.62,
    leaf: 'ellipse',
    ls: 7,
    tone: 'branch',
  },
  birch: {
    name: 'Birch',
    note: 'slim, high branching',
    seed: 22,
    depth: 4,
    len: 74,
    ratio: 0.68,
    spread: 0.44,
    jitter: 0.34,
    branch: 2,
    extra: 0.15,
    bend: 0.22,
    grav: 0,
    lean: 0,
    w: 5,
    taper: 0.6,
    leaf: 'dot',
    ls: 5,
    tone: 'branch',
  },
  willow: {
    name: 'Willow',
    note: 'weeping twigs',
    seed: 33,
    depth: 4,
    len: 56,
    ratio: 0.8,
    spread: 0.34,
    jitter: 0.22,
    branch: 2,
    extra: 0.2,
    bend: 0.55,
    grav: 0.3,
    lean: 0,
    w: 6,
    taper: 0.66,
    leaf: 'dot',
    ls: 4,
    tone: 'branch',
  },
  pine: {
    name: 'Pine',
    note: 'whorled, needled',
    seed: 44,
    depth: 3,
    len: 52,
    ratio: 0.8,
    spread: 1.05,
    jitter: 0.16,
    branch: 3,
    extra: 0.2,
    bend: 0.1,
    grav: 0.16,
    lean: 0,
    w: 6,
    taper: 0.55,
    leaf: 'needle',
    ls: 7,
    tone: 'branch',
  },
  bonsai: {
    name: 'Bonsai',
    note: 'gnarled, cloud pads',
    seed: 55,
    depth: 4,
    len: 44,
    ratio: 0.76,
    spread: 0.9,
    jitter: 0.55,
    branch: 2,
    extra: 0.45,
    bend: 0.85,
    grav: -0.05,
    lean: 0.3,
    w: 9,
    taper: 0.62,
    leaf: 'cloud',
    ls: 9,
    tone: 'branch',
  },
  poplar: {
    name: 'Poplar',
    note: 'columnar, upright',
    seed: 66,
    depth: 4,
    len: 70,
    ratio: 0.72,
    spread: 0.26,
    jitter: 0.18,
    branch: 2,
    extra: 0.3,
    bend: 0.14,
    grav: -0.06,
    lean: 0,
    w: 6,
    taper: 0.62,
    leaf: 'ellipse',
    ls: 5,
    tone: 'branch',
  },
  cherry: {
    name: 'Cherry',
    note: 'blossom over bare wood',
    seed: 77,
    depth: 4,
    len: 56,
    ratio: 0.74,
    spread: 0.7,
    jitter: 0.4,
    branch: 2,
    extra: 0.4,
    bend: 0.42,
    grav: 0.04,
    lean: 0,
    w: 7,
    taper: 0.6,
    leaf: 'blossom',
    ls: 6,
    tone: 'pale',
  },
  baobab: {
    name: 'Baobab',
    note: 'fat trunk, stub crown',
    seed: 88,
    depth: 3,
    len: 48,
    ratio: 0.62,
    spread: 0.86,
    jitter: 0.34,
    branch: 3,
    extra: 0.2,
    bend: 0.18,
    grav: -0.1,
    lean: 0,
    w: 16,
    taper: 0.5,
    leaf: 'dot',
    ls: 6,
    tone: 'branch',
  },
  fan: {
    name: 'Fan',
    note: 'everything from base',
    seed: 99,
    depth: 3,
    len: 60,
    ratio: 0.72,
    spread: 1.35,
    jitter: 0.2,
    branch: 3,
    extra: 0.3,
    bend: 0.35,
    grav: 0.1,
    lean: 0,
    w: 5,
    taper: 0.58,
    leaf: 'ellipse',
    ls: 6,
    tone: 'branch',
  },
  acacia: {
    name: 'Acacia',
    note: 'flat savanna top',
    seed: 101,
    depth: 4,
    len: 56,
    ratio: 0.7,
    spread: 1.15,
    jitter: 0.3,
    branch: 2,
    extra: 0.4,
    bend: 0.28,
    grav: -0.28,
    lean: 0,
    w: 7,
    taper: 0.58,
    leaf: 'cloud',
    ls: 11,
    tone: 'branch',
  },
  thicket: {
    name: 'Thicket',
    note: 'dense, many splits',
    seed: 112,
    depth: 3,
    len: 56,
    ratio: 0.72,
    spread: 0.78,
    jitter: 0.5,
    branch: 3,
    extra: 0.55,
    bend: 0.34,
    grav: 0.02,
    lean: 0,
    w: 6,
    taper: 0.56,
    leaf: 'dot',
    ls: 5,
    tone: 'branch',
  },
  winter: {
    name: 'Winter',
    note: 'bare - line only',
    seed: 123,
    depth: 4,
    len: 58,
    ratio: 0.74,
    spread: 0.66,
    jitter: 0.42,
    branch: 2,
    extra: 0.35,
    bend: 0.32,
    grav: 0.02,
    lean: 0,
    w: 7,
    taper: 0.62,
    leaf: 'none',
    ls: 0,
    tone: 'muted',
  },
  palm: {
    name: 'Palm',
    note: 'crown of fronds',
    seed: 134,
    depth: 2,
    len: 96,
    ratio: 0.7,
    spread: 1.3,
    jitter: 0.22,
    branch: 7,
    extra: 0,
    bend: 0.55,
    grav: 0.42,
    lean: 0.15,
    w: 8,
    taper: 0.42,
    leaf: 'needle',
    ls: 8,
    tone: 'branch',
  },
  binary: {
    name: 'Binary',
    note: 'perfect fractal fork',
    seed: 145,
    depth: 4,
    len: 62,
    ratio: 0.72,
    spread: 0.52,
    jitter: 0,
    branch: 2,
    extra: 0,
    bend: 0,
    grav: 0,
    lean: 0,
    w: 7,
    taper: 0.62,
    leaf: 'dot',
    ls: 5,
    tone: 'branch',
  },
  lollipop: {
    name: 'Lollipop',
    note: 'one stem, one cloud',
    seed: 156,
    depth: 3,
    len: 66,
    ratio: 0.66,
    spread: 0.8,
    jitter: 0.36,
    branch: 2,
    extra: 0.3,
    bend: 0.2,
    grav: -0.04,
    lean: 0,
    w: 6,
    taper: 0.58,
    leaf: 'cloud',
    ls: 15,
    tone: 'branch',
  },
  twisted: {
    name: 'Twisted',
    note: 'spiralling lean',
    seed: 167,
    depth: 4,
    len: 56,
    ratio: 0.74,
    spread: 0.58,
    jitter: 0.3,
    branch: 2,
    extra: 0.3,
    bend: 0.95,
    grav: 0.05,
    lean: 0.55,
    w: 7,
    taper: 0.62,
    leaf: 'ellipse',
    ls: 6,
    tone: 'branch',
  },
  mangrove: {
    name: 'Mangrove',
    note: 'low, wide, sprawling',
    seed: 178,
    depth: 4,
    len: 50,
    ratio: 0.78,
    spread: 1.0,
    jitter: 0.36,
    branch: 2,
    extra: 0.4,
    bend: 0.4,
    grav: 0.18,
    lean: 0,
    w: 8,
    taper: 0.66,
    leaf: 'ellipse',
    ls: 6,
    tone: 'branch',
  },
  maple: {
    name: 'Maple',
    note: 'round full canopy',
    seed: 189,
    depth: 4,
    len: 58,
    ratio: 0.74,
    spread: 0.72,
    jitter: 0.28,
    branch: 2,
    extra: 0.4,
    bend: 0.26,
    grav: -0.02,
    lean: 0,
    w: 8,
    taper: 0.62,
    leaf: 'ellipse',
    ls: 8,
    tone: 'branch',
  },
  cypress: {
    name: 'Cypress',
    note: 'tall, tight, vertical',
    seed: 190,
    depth: 4,
    len: 68,
    ratio: 0.7,
    spread: 0.2,
    jitter: 0.14,
    branch: 2,
    extra: 0.2,
    bend: 0.1,
    grav: -0.08,
    lean: 0,
    w: 6,
    taper: 0.62,
    leaf: 'needle',
    ls: 5,
    tone: 'branch',
  },
  coral: {
    name: 'Coral',
    note: 'fine twigs, no leaves',
    seed: 201,
    depth: 4,
    len: 52,
    ratio: 0.76,
    spread: 0.74,
    jitter: 0.36,
    branch: 3,
    extra: 0.15,
    bend: 0.3,
    grav: -0.04,
    lean: 0,
    w: 5,
    taper: 0.58,
    leaf: 'none',
    ls: 0,
    tone: 'line',
  },
  blossom: {
    name: 'Blossom',
    note: 'flower-heavy',
    seed: 212,
    depth: 3,
    len: 60,
    ratio: 0.72,
    spread: 0.66,
    jitter: 0.38,
    branch: 3,
    extra: 0.3,
    bend: 0.3,
    grav: 0,
    lean: 0,
    w: 6,
    taper: 0.58,
    leaf: 'blossom',
    ls: 8,
    tone: 'pale',
  },
  windswept: {
    name: 'Windswept',
    note: 'blown to one side',
    seed: 223,
    depth: 4,
    len: 58,
    ratio: 0.74,
    spread: 0.54,
    jitter: 0.26,
    branch: 2,
    extra: 0.35,
    bend: 0.4,
    grav: 0.02,
    lean: 1.1,
    w: 7,
    taper: 0.62,
    leaf: 'dot',
    ls: 5,
    tone: 'branch',
  },
  ancient: {
    name: 'Ancient',
    note: 'few limbs, huge mass',
    seed: 234,
    depth: 3,
    len: 70,
    ratio: 0.66,
    spread: 0.8,
    jitter: 0.3,
    branch: 2,
    extra: 0.25,
    bend: 0.5,
    grav: 0.02,
    lean: 0,
    w: 18,
    taper: 0.52,
    leaf: 'cloud',
    ls: 13,
    tone: 'branch',
  },
  sapling: {
    name: 'Sapling',
    note: 'the small one, close up',
    seed: 245,
    depth: 3,
    len: 70,
    ratio: 0.68,
    spread: 0.62,
    jitter: 0.34,
    branch: 2,
    extra: 0.2,
    bend: 0.3,
    grav: 0,
    lean: 0,
    w: 5,
    taper: 0.6,
    leaf: 'ellipse',
    ls: 9,
    tone: 'branch',
  },
} as const satisfies Record<string, TreeRule>

export type TreeName = keyof typeof TREES

export const TREE_NAMES = Object.keys(TREES) as TreeName[]

/**
 * The rules by name - `TreeType.WILLOW` rather than a bare `'willow'`, so the options are
 * discoverable from the type and a typo is a compile error rather than a blank frame.
 *
 * Derived from `TREES` rather than written out, so the two cannot drift: adding a rule adds its
 * constant, and the mapped type keeps each key pointing at its own name.
 */
export const TreeType = {
  ...(Object.fromEntries(TREE_NAMES.map((name) => [name.toUpperCase(), name])) as {
    [K in TreeName as Uppercase<K>]: K
  }),
  /**
   * Any of them - the component picks. Omitting `treeType` does the same thing, and that is the point:
   * a call site that says nothing cannot be told apart from one that forgot, and a drawing nobody
   * chose deliberately is worth saying out loud.
   *
   * Which one it picks varies by where the component sits rather than by visit - see `treeFromId`,
   * or hand the component a `seed` and the tree is named by what it stands for instead.
   */
  RANDOM: 'random',
} as const

export type Segment = { d: string; w: number; stage: number }
export type Leaf = { x: number; y: number; angle: number; scale: number }
export type TreeGeometry = {
  segments: Segment[]
  leaves: Leaf[]
  viewBox: string
  groundFrom: number
  groundTo: number
}

/** mulberry32 - a small deterministic PRNG, so a seed always draws the same tree. */
function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Five stages, so growth cascades outward from the trunk rather than appearing at once. */
const STAGES = 5

/** How far foliage reaches from the point it hangs on, as a multiple of the rule's leaf size. */
const FOLIAGE_REACH: Record<LeafShape, number> = {
  ellipse: 1,
  dot: 0.62,
  cloud: 1,
  blossom: 0.55,
  needle: 1.7,
  none: 0,
}

function grow(rule: TreeRule, seed: number): { segments: Segment[]; leaves: Leaf[]; points: [number, number][] } {
  const random = rng(seed)
  // What a branch has to clear: whatever hangs off its tip, plus air. Clamped to the ground exactly
  // the foliage sits on it, which reads as a mistake rather than as a low branch - so the floor is
  // held a share of the trunk above, and scales with the tree rather than being a number in pixels.
  const reach = rule.ls * FOLIAGE_REACH[rule.leaf] + rule.len * 0.15
  const segments: Segment[] = []
  const leaves: Leaf[] = []
  const points: [number, number][] = []
  const f = (v: number) => v.toFixed(1)

  function branch(x: number, y: number, aimed: number, len: number, width: number, depth: number) {
    // A tip is cleared by whatever hangs off it rather than by zero, which is what buried a conifer's
    // needles. Turning the aim is the whole fix: a Bezier cannot leave the hull of its control points.
    const highest = (-reach - y) / len
    let angle = aimed
    if (Math.sin(angle) > highest) {
      // Reflected off the floor rather than set to it: setting it gives every over-aimed branch of a fork
      // the same angle, so they land on one elevation and pile into a knot.
      const sin = Math.max(-1, 2 * highest - Math.sin(angle))
      angle = Math.atan2(sin, Math.sign(Math.cos(angle)) * Math.sqrt(1 - sin * sin))
    }
    const nx = x + Math.cos(angle) * len
    const ny = y + Math.sin(angle) * len
    // A branch is a curve, not a line: the bend is what stops a fractal reading as a diagram.
    const bend = ((random() - 0.5) * rule.bend + rule.lean * 0.35) * len
    const px = Math.cos(angle + Math.PI / 2)
    const py = Math.sin(angle + Math.PI / 2)
    const c1x = x + Math.cos(angle) * len * 0.35 + px * bend * 0.45
    const c1y = y + Math.sin(angle) * len * 0.35 + py * bend * 0.45
    const c2x = x + Math.cos(angle) * len * 0.72 + px * bend
    const c2y = y + Math.sin(angle) * len * 0.72 + py * bend

    segments.push({
      d: `M${f(x)},${f(y)} C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(nx)},${f(ny)}`,
      w: Math.max(width, 0.9),
      stage: Math.min(depth, STAGES - 1),
    })
    points.push([x, y], [nx, ny], [c1x, c1y], [c2x, c2y])

    if (depth >= rule.depth) {
      leaves.push({ x: nx, y: ny, angle, scale: 1 })
      return
    }

    const count = rule.branch + (random() < rule.extra ? 1 : 0)
    for (const i of Array(count).keys()) {
      // Spread the children evenly across the fork. No rule branches fewer than twice, so the
      // single-child case the original guarded against cannot arise here.
      const t = (i / (count - 1) - 0.5) * 2
      branch(
        nx,
        ny,
        angle + t * rule.spread + (random() - 0.5) * rule.jitter + rule.grav,
        len * rule.ratio * (0.86 + random() * 0.28),
        width * rule.taper,
        depth + 1
      )
    }
    // A few leaves one level in, so the canopy has depth rather than sitting on one shell.
    if (depth === rule.depth - 1 && rule.leaf !== 'none' && random() < 0.35) {
      leaves.push({ x: nx, y: ny, angle, scale: 0.78 })
    }
  }

  // Aimed straight up. Aiming it straight down instead draws the same tree, because the correction
  // above turns a branch aimed into the ground back towards vertical - which is what it is for.
  branch(0, 0, -Math.PI / 2, rule.len, rule.w, 0)
  return { segments, leaves, points }
}

const cache = new Map<string, TreeGeometry>()

/**
 * How many drawings are kept. A seed that moves - a slider, or a list long enough to name hundreds
 * of things - would otherwise grow this without bound, so the oldest goes and costs a regrow.
 */
const CACHE_LIMIT = 256

/**
 * Grows a tree, and keeps it: the same name and seed is the same drawing for the life of the
 * process. The seed chooses which individual of the species grows, which is a different thing from
 * choosing the species - the rule bounds every draw the generator makes, so no seed grows a tangle.
 */
export function treeGeometry(tree: TreeName, seed: number = TREES[tree].seed): TreeGeometry {
  // The generator takes the low 32 bits of its seed, so the key does too: two seeds it cannot
  // tell apart grow one tree and should not be kept as two.
  const key = `${tree}:${seed | 0}`
  const cached = cache.get(key)
  if (cached) {
    return cached
  }

  const rule = TREES[tree]
  const { segments, leaves, points } = grow(rule, seed)
  const wide = rule.ls || 6

  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  // At the tuned seeds the leaf padding below already covers these points, so this decides nothing.
  // It stays because that is a property of those numbers rather than of the generator: another seed,
  // or a rule growing no foliage at all, would leave these at Infinity.
  for (const [x, y] of points) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  for (const leaf of leaves) {
    x0 = Math.min(x0, leaf.x - wide * 1.8)
    x1 = Math.max(x1, leaf.x + wide * 1.8)
    y0 = Math.min(y0, leaf.y - wide * 1.8)
    y1 = Math.max(y1, leaf.y + wide * 1.8)
  }

  const pad = 14
  x0 -= pad
  x1 += pad
  y0 -= pad
  // The tree grows upward from y=0, so the box stops just below the ground line rather than at the
  // lowest point of the drawing.
  y1 = Math.max(y1, 0) + pad * 1.4

  const geometry: TreeGeometry = {
    segments,
    leaves,
    viewBox: `${x0.toFixed(1)} ${y0.toFixed(1)} ${(x1 - x0).toFixed(1)} ${(y1 - y0).toFixed(1)}`,
    groundFrom: x0 + 12,
    groundTo: x1 - 12,
  }
  if (cache.size >= CACHE_LIMIT) {
    cache.delete(cache.keys().next().value as string)
  }
  cache.set(key, geometry)
  return geometry
}
