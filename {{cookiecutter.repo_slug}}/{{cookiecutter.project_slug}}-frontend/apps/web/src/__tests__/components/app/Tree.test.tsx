import {
  TREES,
  TREE_NAMES,
  Tree,
  type TreeName,
  TreeType,
  hashSeed,
  treeFromId,
  treeFromSeed,
} from '@/components/app/Tree'
import { treeGeometry } from '@/components/app/trees'

import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

function statusOf(container: HTMLElement) {
  return container.querySelector('[role="status"]') as HTMLElement
}

describe('Tree', () => {
  it('grows the tree it was told to', () => {
    const { container } = render(<Tree loading treeType="oak" label="Loading" />)

    // The oak's own geometry, so this fails if the named tree stops selecting the named rule.
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(treeGeometry('oak').viewBox)
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Loading')
  })

  // Every rule is a real option, and they differ in which elements they draw - a conifer's needles
  // are a pair of lines, a bare tree has no foliage at all. Rendering all of them is what keeps a
  // shape from being added without a way to draw it.
  it.each(TREE_NAMES)('draws %s', (tree) => {
    const { container } = render(<Tree loading treeType={tree} />)

    const svg = container.querySelector('svg')
    expect(svg?.querySelectorAll('.tree__segment').length).toBeGreaterThan(0)
    const foliage = svg?.querySelectorAll('.tree__leaf').length ?? 0
    expect(foliage > 0).toBe(TREES[tree].leaf !== 'none')
  })

  it('offers exactly twenty-four of them', () => {
    expect(TREE_NAMES).toHaveLength(24)
    expect(new Set(TREE_NAMES).size).toBe(24)
  })

  it('picks one for itself when it is not told which', () => {
    const { container } = render(<Tree loading />)

    const viewBox = container.querySelector('svg')?.getAttribute('viewBox')
    const everyViewBox = TREE_NAMES.map((tree: TreeName) => treeGeometry(tree).viewBox)
    expect(everyViewBox).toContain(viewBox)
  })

  it('gives two unnamed instances different trees', () => {
    // Derived from the instance id rather than drawn at render, so this holds without a mismatch
    // between what the server rendered and what the client hydrates.
    const { container } = render(
      <>
        <Tree loading />
        <Tree loading />
      </>
    )

    const [first, second] = Array.from(container.querySelectorAll('svg'))
    expect(first.getAttribute('viewBox')).not.toBe(second.getAttribute('viewBox'))
  })

  it('renders the same tree for the same name every time', () => {
    // The drawing, not the markup: each instance owns a differently-named gradient, asserted below.
    const paths = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('.tree__segment')).map((path) => path.getAttribute('d'))
    const { container: first } = render(<Tree loading treeType="willow" />)
    const { container: second } = render(<Tree loading treeType="willow" />)

    expect(paths(first)).toEqual(paths(second))
    expect(paths(first).length).toBeGreaterThan(0)
  })

  it('carries the duration as a custom property rather than in the keyframes', () => {
    const { container } = render(<Tree loading treeType="maple" durationSeconds={6} />)

    expect(statusOf(container).style.getPropertyValue('--tree-duration')).toBe('6s')
  })

  it('stills the sway on request, and sways by default', () => {
    const { container: still } = render(<Tree loading treeType="pine" sway={false} />)
    const { container: swaying } = render(<Tree loading treeType="pine" />)

    expect(statusOf(still).className).toContain('tree--no-sway')
    expect(statusOf(swaying).className).not.toContain('tree--no-sway')
  })

  it('stands finished by default, and grows on a loop when asked to', () => {
    const { container: growing } = render(<Tree loading treeType="oak" />)
    const { container: grown } = render(<Tree treeType="oak" />)

    expect(statusOf(growing).className).not.toContain('tree--drawn')
    expect(grown.querySelector('.tree')?.className).toContain('tree--drawn')
  })

  it('stops calling itself a status once nothing is happening', () => {
    // A grown tree is a drawing. Leaving `role="status"` on it would have a screen reader wait for
    // a change that never comes, and announce the label of a thing that is not loading.
    const { container } = render(<Tree treeType="oak" label="Loading" />)

    expect(container.querySelector('[role="status"]')).toBeNull()
    expect(container.querySelector('.tree')?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelector('.tree')?.getAttribute('aria-busy')).toBeNull()
  })

  it('hides the drawing from assistive technology and announces the status instead', () => {
    const { container } = render(<Tree loading treeType="birch" label="Loading organizations" />)

    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true')
  })

  it('gives each instance its own gradient, so one does not paint another', () => {
    const { container } = render(
      <>
        <Tree loading treeType="oak" />
        <Tree loading treeType="oak" />
      </>
    )

    const [first, second] = Array.from(container.querySelectorAll('linearGradient'))
    expect(first.id).not.toBe(second.id)
  })
})

describe('TreeType', () => {
  it('names every rule, so the options are discoverable rather than remembered', () => {
    expect(TreeType.WILLOW).toBe('willow')
    // Every rule, and RANDOM. Counted rather than eyeballed, so a rule added without its constant
    // still fails here - which is the whole point of deriving it.
    expect(Object.keys(TreeType)).toHaveLength(TREE_NAMES.length + 1)
  })

  it('cannot drift from the rules it is derived from', () => {
    const rules = Object.entries(TreeType).filter(([constant]) => constant !== 'RANDOM')

    expect(rules.map(([, name]) => name).sort()).toEqual([...TREE_NAMES].sort())
    for (const [constant, name] of rules) {
      expect(constant).toBe(name.toUpperCase())
    }
  })

  // The one member that names no rule, pinned on its own or "every rule has a constant" quietly becomes
  // "every rule but one". Which tree it lands on comes from `useId`, so only that it grows one is claimed.
  it('offers RANDOM, which names no rule and grows one anyway', () => {
    expect(TreeType.RANDOM).toBe('random')
    expect(TREE_NAMES).not.toContain(TreeType.RANDOM)

    const { container } = render(<Tree loading treeType={TreeType.RANDOM} />)
    const drawn = container.querySelector('svg')?.getAttribute('viewBox')

    expect(TREE_NAMES.map((name) => treeGeometry(name).viewBox)).toContain(drawn)
  })

  it('is accepted where a tree name is', () => {
    const { container } = render(<Tree loading treeType={TreeType.WILLOW} />)

    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(treeGeometry('willow').viewBox)
  })
})

describe('Tree colors', () => {
  it('defaults foliage to the brand accent and branches to the muted tone', () => {
    const { container } = render(<Tree loading treeType={TreeType.MAPLE} />)

    expect(container.querySelector('.tree__leaf')?.getAttribute('fill')).toBe('var(--primary)')
    expect(container.querySelector('g[stroke]')?.getAttribute('stroke')).toBe('var(--muted-foreground)')
  })

  it('lets a tree with no foliage carry the accent in its line instead', () => {
    // Part of the drawing rather than the theme: coral has no leaves to carry it.
    const { container } = render(<Tree loading treeType={TreeType.CORAL} />)

    expect(container.querySelector('g[stroke]')?.getAttribute('stroke')).toBe('var(--primary)')
  })

  it('strips the foliage when asked, whatever the tree normally grows', () => {
    const { container } = render(<Tree loading treeType={TreeType.MAPLE} bare />)

    expect(container.querySelector('.tree__leaf')).toBeNull()
  })

  it('moves the accent into the branches of a tree it just stripped', () => {
    // The point of the prop being two changes rather than one: on a leafed tree the accent lives
    // entirely in the foliage, so dropping it without this leaves the whole drawing muted.
    const { container } = render(<Tree loading treeType={TreeType.MAPLE} bare />)

    expect(container.querySelector('g[stroke]')?.getAttribute('stroke')).toBe('var(--primary)')
  })

  it('still lets a caller name the branch color of a bare tree', () => {
    const { container } = render(<Tree loading treeType={TreeType.MAPLE} bare branchColor="rebeccapurple" />)

    expect(container.querySelector('g[stroke]')?.getAttribute('stroke')).toBe('rebeccapurple')
  })

  it('leaves a tree that already has no foliage exactly as it was', () => {
    const { container: asked } = render(<Tree loading treeType={TreeType.CORAL} bare />)
    const { container: untouched } = render(<Tree loading treeType={TreeType.CORAL} />)

    expect(asked.querySelector('g[stroke]')?.getAttribute('stroke')).toBe(
      untouched.querySelector('g[stroke]')?.getAttribute('stroke')
    )
    expect(asked.querySelectorAll('path').length).toBe(untouched.querySelectorAll('path').length)
  })

  it('sits blossom paler than leaf-green, so a flowering tree does not read as a leafy one', () => {
    const { container } = render(<Tree loading treeType={TreeType.CHERRY} />)

    expect(container.querySelector('.tree__leaf')?.getAttribute('fill')).toContain('color-mix')
  })

  it('takes an override for each of the three, whatever the tree would have chosen', () => {
    const { container } = render(
      <Tree loading treeType={TreeType.CORAL} branchColor="rebeccapurple" leafColor="tomato" groundColor="teal" />
    )

    expect(container.querySelector('g[stroke]')?.getAttribute('stroke')).toBe('rebeccapurple')
    expect(container.querySelector('.tree__seed')?.getAttribute('fill')).toBe('tomato')
    expect(container.querySelector('stop')?.getAttribute('stop-color')).toBe('teal')
  })
})

// The drawing is this component's whole output, so the numbers it puts on each element are its
// behavior rather than its styling. Every expectation below is computed from the geometry module
// rather than copied out of a render, so these fail when the renderer stops matching the rules.
describe('Tree geometry', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function firstTreeDrawing(shape: string) {
    return TREE_NAMES.find((name: TreeName) => TREES[name].leaf === shape) as TreeName
  }

  function foliage(container: HTMLElement) {
    return Array.from(container.querySelectorAll('.tree__leaf'))
  }

  it('seeds every tree at the same point, never smaller than it can be seen', () => {
    for (const tree of TREE_NAMES) {
      const { container } = render(<Tree loading treeType={tree} />)
      const seed = container.querySelector('.tree__seed') as SVGCircleElement

      expect(Number(seed.getAttribute('cy'))).toBe(-3)
      expect(Number(seed.getAttribute('r'))).toBeCloseTo(Math.max(3, TREES[tree].w * 0.45), 6)
    }
  })

  it('numbers each segment by the stage it grows in, counting from one', () => {
    const { container } = render(<Tree loading treeType="oak" />)
    const drawn = Array.from(container.querySelectorAll('.tree__segment'))

    expect(drawn.map((path) => path.getAttribute('class'))).toEqual(
      treeGeometry('oak').segments.map((segment) => `tree__segment tree__segment--${segment.stage + 1}`)
    )
  })

  // Four offset entrances, so the canopy fills in rather than switching on.
  it('lets the canopy in through four entrances in turn', () => {
    const tree = firstTreeDrawing('ellipse')
    const { container } = render(<Tree loading treeType={tree} />)

    expect(foliage(container).map((leaf) => leaf.getAttribute('class'))).toEqual(
      treeGeometry(tree).leaves.map((_leaf, index) => `tree__leaf tree__leaf--${(index % 4) + 1}`)
    )
  })

  it('draws an ellipse leaf at its own point, scale and angle', () => {
    const tree = firstTreeDrawing('ellipse')
    const { leaves } = treeGeometry(tree)
    const { container } = render(<Tree loading treeType={tree} />)

    foliage(container).forEach((element, index) => {
      const leaf = leaves[index]
      const size = TREES[tree].ls * leaf.scale
      expect(element.tagName).toBe('ellipse')
      expect(Number(element.getAttribute('cx'))).toBeCloseTo(leaf.x, 6)
      expect(Number(element.getAttribute('cy'))).toBeCloseTo(leaf.y, 6)
      expect(Number(element.getAttribute('rx'))).toBeCloseTo(size, 6)
      // Longer than it is wide, which is what makes it read as a leaf rather than a dot.
      expect(Number(element.getAttribute('ry'))).toBeCloseTo(size * 0.62, 6)
      // The turn is on the wrapper, never on the leaf itself: the leaf's own transform is what CSS
      // scales it in by, and a `transform-box: fill-box` element reading an SVG rotate center turns
      // about twice its own position - which threw the canopy off the tree.
      const degrees = ((leaf.angle * 180) / Math.PI + 90).toFixed(0)
      expect(element.getAttribute('transform')).toBeNull()
      expect(element.parentElement?.getAttribute('transform')).toBe(`rotate(${degrees} ${leaf.x} ${leaf.y})`)
    })
  })

  it.each([
    ['dot', 0.62, null],
    ['cloud', 1, '0.42'],
    ['blossom', 0.55, '0.9'],
  ])('draws a %s leaf as a circle of its own size and weight', (shape, factor, opacity) => {
    const tree = firstTreeDrawing(shape as string)
    const { leaves } = treeGeometry(tree)
    const { container } = render(<Tree loading treeType={tree} />)

    foliage(container).forEach((element, index) => {
      expect(element.tagName).toBe('circle')
      expect(Number(element.getAttribute('r'))).toBeCloseTo(TREES[tree].ls * leaves[index].scale * factor, 6)
      expect(element.getAttribute('fill-opacity')).toBe(opacity)
    })
  })

  // Both strokes of a needle come out of one leaf, so they need keys that tell them apart - React
  // reuses the wrong node otherwise, and says so.
  it('gives each of a needle pair a key of its own', () => {
    const complaints = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(<Tree loading treeType={firstTreeDrawing('needle')} />)

    expect(complaints.mock.calls.map(String).filter((said) => said.includes('same key'))).toEqual([])
  })

  // A needle is a pair of strokes rather than a shape, which is what makes a conifer read as one.
  it('draws a needle as two strokes leaving the same point in different directions', () => {
    const tree = firstTreeDrawing('needle')
    const { leaves } = treeGeometry(tree)
    const { container } = render(<Tree loading treeType={tree} />)
    const drawn = foliage(container)

    expect(drawn.length).toBe(leaves.length * 2)
    leaves.forEach((leaf, index) => {
      const size = TREES[tree].ls * leaf.scale
      drawn.slice(index * 2, index * 2 + 2).forEach((element, side) => {
        const angle = leaf.angle + [-0.45, 0.45][side]
        expect(element.tagName).toBe('line')
        expect(Number(element.getAttribute('x1'))).toBeCloseTo(leaf.x, 6)
        expect(Number(element.getAttribute('x2'))).toBeCloseTo(leaf.x + Math.cos(angle) * size * 1.7, 6)
        expect(Number(element.getAttribute('y2'))).toBeCloseTo(leaf.y + Math.sin(angle) * size * 1.7, 6)
      })
    })
    // The pair diverges rather than overlapping, which is the difference between a needle and a line.
    expect(drawn[0].getAttribute('x2')).not.toBe(drawn[1].getAttribute('x2'))
  })

  it('stands the tree on a ground that fades out at both ends', () => {
    const { container } = render(<Tree loading treeType="oak" />)
    const gradient = container.querySelector('linearGradient') as SVGElement
    const line = container.querySelector('svg > line') as SVGLineElement
    const geometry = treeGeometry('oak')

    expect(line.getAttribute('stroke')).toBe(`url(#${gradient.id})`)
    expect(Number(line.getAttribute('x1'))).toBe(geometry.groundFrom)
    expect(Number(line.getAttribute('x2'))).toBe(geometry.groundTo)
    const stops = Array.from(container.querySelectorAll('stop'))
    expect(stops.map((stop) => stop.getAttribute('stop-color'))).toEqual([
      'var(--border)',
      'var(--border)',
      'var(--border)',
    ])
    expect(stops.map((stop) => stop.getAttribute('stop-opacity'))).toEqual(['0', null, '0'])
  })

  // `useId` hands back something like `:r0:`, and a colon inside a fragment identifier is not
  // something `url(#...)` can name - so it is taken out rather than passed through.
  it('gives the gradient a name a url() reference can actually carry', () => {
    const { container } = render(<Tree loading treeType="oak" />)
    const gradient = container.querySelector('linearGradient') as SVGElement

    expect(gradient.id).toMatch(/^tree-ground-[A-Za-z0-9_-]+$/)
  })

  it('carries its own class alongside whatever the caller passed', () => {
    const { container } = render(<Tree loading treeType="oak" className="h-20" />)

    expect(statusOf(container).className.split(' ')).toContain('tree')
    expect(statusOf(container).className.split(' ')).toContain('h-20')
  })
})

// The same slot grows the same tree on every load, which is the trade made for rendering on the
// server without a hydration mismatch. That only holds while the mixing stays put, so it is pinned:
// changing it re-rolls every tree already on screen.
describe('treeFromId', () => {
  it('hands back the same tree for the same id, every time', () => {
    expect(treeFromId('_r_0_')).toBe(treeFromId('_r_0_'))
  })

  it.each([
    ['_r_0_', treeFromId('_r_0_')],
    ['_r_1_', treeFromId('_r_1_')],
    ['_r_2_', treeFromId('_r_2_')],
  ])('is a name from the list for %s', (_id, picked) => {
    expect(TREE_NAMES).toContain(picked)
  })

  it('spreads neighbouring ids across different trees', () => {
    const picked = ['_r_0_', '_r_1_', '_r_2_', '_r_3_'].map(treeFromId)

    expect(new Set(picked).size).toBeGreaterThan(1)
  })

  it('mixes each character in, rather than letting an anagram collide', () => {
    expect(treeFromId('ab')).not.toBe(treeFromId('ba'))
  })

  it('holds the mapping it already has, so a slot does not change tree between releases', () => {
    expect(['_r_0_', '_r_1_', '_r_2_', '_r_3_', '_r_a_'].map(treeFromId)).toEqual([
      'pine',
      'thicket',
      'maple',
      'oak',
      'thicket',
    ])
  })
})

describe('treeGeometry', () => {
  it('computes a tree once and hands back the same geometry after that', () => {
    expect(treeGeometry('acacia')).toBe(treeGeometry('acacia'))
  })

  // Every rule, because the ones that put wood underground are the weeping and gnarled ones and
  // which of them does it is a property of the numbers, not of a list kept here. A curve cannot
  // leave the hull of its control points, so checking the points checks the drawing.
  it.each(TREE_NAMES)('keeps %s above the ground it stands on', (tree) => {
    const below = treeGeometry(tree).segments.flatMap((segment) =>
      Array.from(segment.d.matchAll(/-?\d+(?:\.\d+)?,(-?\d+(?:\.\d+)?)/g), (match) => Number(match[1]))
    )

    expect(Math.max(...below)).toBeLessThanOrEqual(0)
  })

  // Clearing zero is not enough: a tip that lands exactly on the ground buries whatever hangs off
  // it, which is how a conifer ended up with needles in the dirt while its twigs looked fine.
  it.each(TREE_NAMES)('keeps what hangs off %s clear of the ground too', (tree) => {
    const rule = TREES[tree]
    const reach = { ellipse: 1, dot: 0.62, cloud: 1, blossom: 0.55, needle: 1.7, none: 0 }[rule.leaf]

    for (const leaf of treeGeometry(tree).leaves) {
      expect(leaf.y + rule.ls * leaf.scale * reach).toBeLessThan(0)
    }
  })

  it('turns a branch aimed underground back up rather than dropping it', () => {
    // The willow weeps hardest, so it is the one a clamp that cut rather than reflected would cost
    // tips. Every outermost branch still ends in a leaf, which is what says none were lost.
    const { segments, leaves } = treeGeometry('willow')
    const outermost = segments.filter((segment) => segment.stage === 4)
    const tips = new Set(leaves.map((leaf) => `${leaf.x.toFixed(1)},${leaf.y.toFixed(1)}`))

    expect(outermost.length).toBeGreaterThan(0)
    expect(outermost.every((segment) => tips.has(segment.d.split(' ').at(-1) as string))).toBe(true)
  })
})

describe('the seed', () => {
  const pathsOf = (scope: ParentNode) =>
    Array.from(scope.querySelectorAll('.tree__segment')).map((path) => path.getAttribute('d'))

  it('picks the species as well as the individual, for an instance that named no type', () => {
    const { container } = render(<Tree loading seed={5} />)

    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(treeGeometry(treeFromSeed(5), 5).viewBox)
  })

  // The whole point of the prop: two instances in different slots grow the same tree, which is what
  // the instance id cannot do - it varies by position on the page rather than by what is drawn.
  it('grows one tree per seed wherever on the page it is drawn', () => {
    const { container } = render(
      <>
        <Tree loading seed="acme" />
        <span />
        <Tree loading seed="acme" />
      </>
    )

    const [first, second] = Array.from(container.querySelectorAll('svg'))
    expect(pathsOf(first)).toEqual(pathsOf(second))
    expect(pathsOf(first).length).toBeGreaterThan(0)
  })

  it('folds a string the same way the instance id is folded, so a slug can be one', () => {
    const { container } = render(<Tree loading seed="acme" />)
    const { container: numeric } = render(<Tree loading seed={hashSeed('acme')} />)

    expect(pathsOf(container)).toEqual(pathsOf(numeric))
  })

  it('leaves the species to a named type and moves only the individual', () => {
    const { container: tuned } = render(<Tree loading treeType="willow" />)
    const { container: seeded } = render(<Tree loading treeType="willow" seed={404} />)

    expect(seeded.querySelector('svg')?.getAttribute('viewBox')).toBe(treeGeometry('willow', 404).viewBox)
    expect(pathsOf(seeded)).not.toEqual(pathsOf(tuned))
  })

  it('grows the tuned drawing for a type with no seed, which is what nothing moving means', () => {
    const { container } = render(<Tree loading treeType="willow" />)

    expect(pathsOf(container)).toEqual(treeGeometry('willow').segments.map((segment) => segment.d))
  })
})

describe('hashSeed', () => {
  // Pinned, not only compared: the hash seeds the drawing as well as the species, so its sign matters.
  it('folds a string to the number it grows', () => {
    expect(hashSeed('ab')).toBe(3105)
  })
})

describe('treeFromSeed', () => {
  it('names a real rule for any number, negative or past the end of the list', () => {
    for (const seed of [0, -1, -2147483648, 2147483647, 24, 25]) {
      expect(TREE_NAMES).toContain(treeFromSeed(seed))
    }
  })

  it('is what treeFromId folds an id down to', () => {
    expect(treeFromId('_r_0_')).toBe(treeFromSeed(hashSeed('_r_0_')))
  })

  it('mixes each character in, rather than letting an anagram collide', () => {
    expect(hashSeed('ab')).not.toBe(hashSeed('ba'))
  })
})
