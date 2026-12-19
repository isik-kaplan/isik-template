import { TREES, TREE_NAMES, treeGeometry } from '@/components/app/trees'
import type { TreeName } from '@/components/app/trees'

import { describe, expect, it } from 'vitest'

// The tuned numbers nothing else in the suite reads - the component tests only assert a tree draws
// something. When one changes the tree changed: look at it, then record the new number.

/** Everything a drawing is, folded to a number, so a moved coordinate is not silently the same tree. */
function shapeOf(name: TreeName, seed?: number) {
  const geometry = treeGeometry(name, seed)
  const drawn = [
    ...geometry.segments.map((segment) => `${segment.d}|${segment.w}|${segment.stage}`),
    ...geometry.leaves.map(
      (leaf) => `${leaf.x.toFixed(2)},${leaf.y.toFixed(2)},${leaf.angle.toFixed(3)},${leaf.scale.toFixed(3)}`
    ),
  ].join(';')
  let hash = 0
  for (const char of drawn) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0
  return (hash >>> 0).toString(16).padStart(8, '0')
}

const DRAWN: Record<TreeName, { segments: number; leaves: number; viewBox: string; ground: string; shape: string }> = {
  oak: { segments: 37, leaves: 27, viewBox: '-133.3 -216.6 264.8 236.2', ground: '-121.3..119.5', shape: 'a754a378' },
  birch: { segments: 35, leaves: 21, viewBox: '-111.5 -205.0 208.7 224.6', ground: '-99.5..85.2', shape: '4229b3c1' },
  willow: { segments: 40, leaves: 23, viewBox: '-33.4 -197.4 195.2 217.0', ground: '-21.4..149.7', shape: 'a689d116' },
  pine: { segments: 56, leaves: 42, viewBox: '-127.4 -173.2 267.8 192.8', ground: '-115.4..128.4', shape: '86332a3d' },
  bonsai: { segments: 52, leaves: 35, viewBox: '-117.7 -163.3 213.0 182.9', ground: '-105.7..83.3', shape: '25c9ef06' },
  poplar: { segments: 68, leaves: 46, viewBox: '-101.2 -241.7 165.4 261.3', ground: '-89.2..52.2', shape: '60eda3a5' },
  cherry: {
    segments: 71,
    leaves: 46,
    viewBox: '-117.0 -186.9 232.8 206.5',
    ground: '-105.0..103.8',
    shape: '98a909c9',
  },
  baobab: { segments: 55, leaves: 45, viewBox: '-80.6 -137.0 159.2 156.6', ground: '-68.6..66.7', shape: '0b8177d9' },
  fan: { segments: 47, leaves: 37, viewBox: '-118.9 -180.3 249.4 199.9', ground: '-106.9..118.5', shape: 'f86f685d' },
  acacia: {
    segments: 45,
    leaves: 30,
    viewBox: '-119.3 -176.9 240.6 196.5',
    ground: '-107.3..109.3',
    shape: '8c2f1eb8',
  },
  thicket: { segments: 48, leaves: 37, viewBox: '-100.1 -168.8 200.3 188.4', ground: '-88.1..88.3', shape: '177f3e63' },
  winter: { segments: 67, leaves: 38, viewBox: '-124.4 -194.4 233.7 214.0', ground: '-112.4..97.3', shape: '775fea91' },
  palm: { segments: 57, leaves: 50, viewBox: '-134.4 -253.6 287.8 273.2', ground: '-122.4..141.4', shape: 'a97f62e0' },
  binary: { segments: 31, leaves: 19, viewBox: '-131.6 -218.3 236.4 237.9', ground: '-119.6..92.8', shape: 'b2b8e5de' },
  lollipop: {
    segments: 18,
    leaves: 12,
    viewBox: '-120.8 -192.8 240.6 212.4',
    ground: '-108.8..107.7',
    shape: '1e321793',
  },
  twisted: {
    segments: 47,
    leaves: 31,
    viewBox: '-125.2 -190.9 220.3 210.5',
    ground: '-113.2..83.2',
    shape: '07878a4c',
  },
  mangrove: {
    segments: 65,
    leaves: 42,
    viewBox: '-125.6 -179.0 256.8 198.6',
    ground: '-113.6..119.2',
    shape: '6142fc50',
  },
  maple: { segments: 62, leaves: 42, viewBox: '-116.8 -197.6 254.7 217.2', ground: '-104.8..125.9', shape: '7ae7ff20' },
  cypress: { segments: 44, leaves: 31, viewBox: '-93.0 -211.4 147.3 231.0', ground: '-81.0..42.3', shape: '28daf4ba' },
  coral: {
    segments: 140,
    leaves: 96,
    viewBox: '-131.3 -192.1 262.8 211.7',
    ground: '-119.3..119.5',
    shape: '08d40b7d',
  },
  blossom: {
    segments: 46,
    leaves: 36,
    viewBox: '-100.8 -182.3 213.0 201.9',
    ground: '-88.8..100.2',
    shape: '0ef44311',
  },
  windswept: {
    segments: 34,
    leaves: 22,
    viewBox: '-124.6 -203.8 239.5 223.4',
    ground: '-112.6..102.8',
    shape: '3039fdbb',
  },
  ancient: { segments: 15, leaves: 9, viewBox: '-121.0 -190.2 228.6 209.8', ground: '-109.0..95.6', shape: '5303b14a' },
  sapling: {
    segments: 17,
    leaves: 12,
    viewBox: '-114.7 -213.1 220.6 232.7',
    ground: '-102.7..94.0',
    shape: '87473c4f',
  },
}

describe('the trees that were tuned', () => {
  it.each(TREE_NAMES)('draws %s exactly as it was drawn', (name) => {
    const geometry = treeGeometry(name)
    const expected = DRAWN[name]

    expect({
      segments: geometry.segments.length,
      leaves: geometry.leaves.length,
      viewBox: geometry.viewBox,
      ground: `${geometry.groundFrom.toFixed(1)}..${geometry.groundTo.toFixed(1)}`,
    }).toEqual({
      segments: expected.segments,
      leaves: expected.leaves,
      viewBox: expected.viewBox,
      ground: expected.ground,
    })
    expect(shapeOf(name)).toBe(expected.shape)
  })

  // A rule with no entry above is a tree nothing measures, which is how this file stops covering the
  // thing it was written for.
  it('measures every tree there is', () => {
    expect(Object.keys(DRAWN).sort()).toEqual([...TREE_NAMES].sort())
  })

  // The seed is what fixes the drawing, so the same name twice is the same tree - and two names are
  // not, or the table holds a rule nobody needed.
  it('draws the same tree every time, and a different one per rule', () => {
    expect(shapeOf('oak')).toBe(shapeOf('oak'))
    expect(new Set(TREE_NAMES.map(shapeOf)).size).toBe(TREE_NAMES.length)
  })

  // Nothing grows into the ground, foliage included: a tip is cleared by whatever hangs off it
  // rather than by zero, which is what once buried a conifer's needles while its twigs looked fine.
  it.each(TREE_NAMES)('keeps every leaf of %s above the ground', (name) => {
    const geometry = treeGeometry(name)

    for (const leaf of geometry.leaves) expect(leaf.y).toBeLessThanOrEqual(0)
  })
})

// The seed is a second axis: the rule says what species grows, the seed says which individual of it.
// Nothing above moves, because asking for no seed asks for the one the rule was tuned on.
describe('the seed that picks the individual', () => {
  it('grows the tuned drawing when no seed is named', () => {
    expect(shapeOf('oak')).toBe(shapeOf('oak', TREES.oak.seed))
  })

  it.each(TREE_NAMES)('grows a different %s on a different seed', (name) => {
    expect(shapeOf(name, 7)).not.toBe(shapeOf(name, 8))
  })

  // What makes a seed safe to expose: the rule bounds every draw the generator makes, so a seed
  // cannot grow something that stops reading as a tree - including by burying its own foliage.
  it.each(TREE_NAMES)('keeps %s above its ground on every seed, not only the tuned one', (name) => {
    for (let seed = 1; seed <= 24; seed += 1) {
      const geometry = treeGeometry(name, seed)

      expect(geometry.segments.length).toBeGreaterThan(0)
      for (const leaf of geometry.leaves) expect(leaf.y).toBeLessThan(0)
    }
  })

  it('keeps one drawing per name and seed rather than one per name', () => {
    expect(treeGeometry('maple', 3)).toBe(treeGeometry('maple', 3))
    expect(treeGeometry('maple', 3)).not.toBe(treeGeometry('maple', 4))
  })

  it('keeps one drawing for seeds the generator cannot tell apart', () => {
    // It takes the low 32 bits, so these are one tree - and one entry, not two holding the same.
    expect(treeGeometry('birch', 12)).toBe(treeGeometry('birch', 2 ** 32 + 12))
  })

  // A seed that moves - a slider, or a list naming hundreds of things - would otherwise keep every
  // drawing it ever grew. What the bound costs is the work of regrowing, never the answer.
  it('drops the oldest drawing instead of holding every seed forever', () => {
    const first = treeGeometry('sapling', 900)
    for (let seed = 901; seed <= 1200; seed += 1) treeGeometry('sapling', seed)

    expect(treeGeometry('sapling', 900)).not.toBe(first)
    expect(treeGeometry('sapling', 900)).toEqual(first)
  })

  // Seeds no other test grows, so the cache holds only these once 256 of them are in, whatever came before.
  it('keeps 256 drawings and lets the oldest go on the 257th', () => {
    const first = treeGeometry('sapling', 70000)
    for (let seed = 70001; seed < 70256; seed += 1) treeGeometry('sapling', seed)

    expect(treeGeometry('sapling', 70000)).toBe(first)

    treeGeometry('sapling', 70256)

    expect(treeGeometry('sapling', 70000)).not.toBe(first)
  })
})
