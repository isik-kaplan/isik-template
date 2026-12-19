'use client'

import { useId } from 'react'
import type React from 'react'

import {
  type Leaf,
  type LeafShape,
  TREES,
  TREE_NAMES,
  type TreeName,
  TreeType,
  treeGeometry,
} from '@/components/app/trees'

import { cn } from '@/lib/utils'

export type { TreeName }
export { TREES, TREE_NAMES, TreeType }

export type TreeProps = {
  /**
   * Which rule to grow. `TreeType.RANDOM` lets the component pick, which is also what omitting it
   * does - saying it out loud is how a deliberate "any tree" is told apart from a forgotten prop.
   */
  treeType?: TreeName | typeof TreeType.RANDOM
  /**
   * Which individual to grow - and, unless `treeType` names one, which species. A string is folded
   * to a number, so an account's slug grows that account's tree wherever it is drawn. Left out,
   * the rule's own tuned seed grows and the species comes from the instance id instead, which
   * varies by position on the page rather than by what the tree stands for.
   */
  seed?: number | string
  /**
   * Grow it on a loop, for while something is happening. Off - the default - draws the finished
   * tree instead: grown, leafed and not moving, a drawing rather than a signal.
   */
  loading?: boolean
  /** How long one seed-to-canopy-to-dissolve cycle takes. Only a growing tree has one. */
  durationSeconds?: number
  /** The slow drift of the whole canopy. Off leaves the tree still while it grows. */
  sway?: boolean
  /**
   * The tree without its foliage, whatever it normally grows. The branches take the accent with it,
   * because on a leafed tree the accent lives entirely in the leaves - dropping them without that
   * leaves the whole drawing in one muted tone, which reads as unfinished rather than as winter.
   * `leafColor` is ignored, there being nothing left to color.
   */
  bare?: boolean
  /** What a screen reader announces. This is a status, so it says what is happening, not what it is. */
  label?: string
  /**
   * Any CSS color. Left alone, each defaults to a token below, and a bare tree that carries the
   * accent in its branches keeps doing so - that distinction is part of the drawing, not a theme.
   */
  branchColor?: string
  leafColor?: string
  groundColor?: string
  className?: string
}

// Defaults, resolved from this project's own tokens rather than the palette the shapes were designed
// against. Foliage takes the brand green because it is foliage; a tree whose leaves are the accent
// needs no second accent in its branches.
//
// Two tones read differently on purpose, and that survives a theme: a tree with no foliage carries
// the accent in its line instead, and blossom sits paler than leaf-green so a flowering tree does not
// read as a leafy one.
const DEFAULT_BRANCH_BY_TONE = {
  branch: 'var(--muted-foreground)',
  muted: 'var(--muted-foreground)',
  line: 'var(--primary)',
  pale: 'var(--muted-foreground)',
} as const

const DEFAULT_LEAF_BY_TONE = {
  branch: 'var(--primary)',
  muted: 'var(--primary)',
  line: 'var(--primary)',
  pale: 'color-mix(in oklch, var(--primary) 55%, var(--background))',
} as const

const DEFAULT_GROUND = 'var(--border)'

/** Folds a string to the number a seed is, so anything with a name can be one. */
export function hashSeed(value: string): number {
  let hash = 0
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return hash
}

/** Which rule a seed names. Total over every number, since a seed is whatever the caller holds. */
export function treeFromSeed(seed: number): TreeName {
  return TREE_NAMES[Math.abs(seed) % TREE_NAMES.length]
}

/**
 * Picks the tree for an instance that named neither a type nor a seed.
 *
 * `useId` rather than `Math.random`: this renders on the server too, and a value drawn at render time
 * differs between the server's HTML and the client's, which is a hydration mismatch. An id is stable
 * across both and still differs per instance, so two of these on one page grow different trees. The
 * trade-off is honest and worth knowing: the same slot grows the same tree on every load, so this
 * varies by position rather than by visit - which is what `seed` is for.
 */
export function treeFromId(id: string): TreeName {
  return treeFromSeed(hashSeed(id))
}

function leafElements(tree: TreeName, leaves: Leaf[], fill: string, shape: LeafShape) {
  const rule = TREES[tree]
  if (shape === 'none') {
    return null
  }

  return leaves.flatMap((leaf, index) => {
    // Four offset entrances, so the canopy fills in rather than switching on.
    const className = `tree__leaf tree__leaf--${(index % 4) + 1}`
    const size = rule.ls * leaf.scale
    const degrees = ((leaf.angle * 180) / Math.PI + 90).toFixed(0)

    if (shape === 'ellipse') {
      return [
        // The turn goes on a wrapper, not the ellipse: `transform-box: fill-box` reinterprets the center an
        // SVG `rotate(a x y)` names, which scattered the canopy across the sky.
        <g key={index} transform={`rotate(${degrees} ${leaf.x} ${leaf.y})`}>
          <ellipse className={className} cx={leaf.x} cy={leaf.y} rx={size} ry={size * 0.62} fill={fill} />
        </g>,
      ]
    }
    if (shape === 'dot') {
      return [<circle key={index} className={className} cx={leaf.x} cy={leaf.y} r={size * 0.62} fill={fill} />]
    }
    if (shape === 'cloud') {
      return [
        <circle key={index} className={className} cx={leaf.x} cy={leaf.y} r={size} fill={fill} fillOpacity={0.42} />,
      ]
    }
    if (shape === 'blossom') {
      return [
        <circle
          key={index}
          className={className}
          cx={leaf.x}
          cy={leaf.y}
          r={size * 0.55}
          fill={fill}
          fillOpacity={0.9}
        />,
      ]
    }
    // A needle is a pair of strokes rather than a shape, which is what makes a conifer read as one.
    return [-0.45, 0.45].map((offset, side) => {
      const angle = leaf.angle + offset
      return (
        <line
          key={`${index}-${side}`}
          className={className}
          x1={leaf.x}
          y1={leaf.y}
          x2={leaf.x + Math.cos(angle) * size * 1.7}
          y2={leaf.y + Math.sin(angle) * size * 1.7}
          stroke={fill}
          strokeWidth={1.3}
          strokeLinecap="round"
        />
      )
    })
  })
}

/**
 * A tree, drawn finished - or grown on a loop, for while something is loading.
 *
 * One growth cycle is seed, trunk, branch, twig, leaf-out, dissolve. Every rule is a real option -
 * they differ in branching angle, taper, gravity and foliage, not in color.
 *
 * `bare` grows any of them without foliage, and `seed` grows a different individual of the same
 * species - the rule bounds the randomness, so the oak stays an oak whatever seed it is handed.
 */
export function Tree({
  treeType,
  seed,
  loading = false,
  durationSeconds = 14,
  sway = true,
  bare = false,
  label,
  branchColor,
  leafColor,
  groundColor,
  className,
}: TreeProps) {
  const id = useId()
  const grown = typeof seed === 'string' ? hashSeed(seed) : seed
  const named = !treeType || treeType === TreeType.RANDOM ? undefined : treeType
  const chosen = named ?? (grown === undefined ? treeFromId(id) : treeFromSeed(grown))
  const rule = TREES[chosen]
  const geometry = treeGeometry(chosen, grown)
  const shape: LeafShape = bare ? 'none' : rule.leaf
  // A bare tree is drawn the way the leafless rules already are: the accent moves into the line,
  // since there is no foliage left to carry it. An explicit branchColor still wins over both.
  const stroke = branchColor ?? DEFAULT_BRANCH_BY_TONE[shape === 'none' ? 'line' : rule.tone]
  const leafFill = leafColor ?? DEFAULT_LEAF_BY_TONE[rule.tone]
  const ground = groundColor ?? DEFAULT_GROUND
  // React 19 hands back `_r_0_`, which a fragment identifier can carry; React 18 handed back `:r0:`,
  // which it cannot. Kept for that reason, and killable again the day one of them comes back.
  // The whole template is silenced with it, being the same mutator on the same line.
  const gradientId = `tree-ground-${id.replace(/:/g, '')}`

  const duration = { '--tree-duration': `${durationSeconds}s` } as React.CSSProperties

  return (
    <div
      // A grown tree is a picture, not a status: nothing is happening, so there is nothing for a
      // screen reader to wait on and `role="status"` would announce a change that never comes.
      role={loading ? 'status' : undefined}
      aria-label={loading ? label : undefined}
      aria-busy={loading ? true : undefined}
      aria-hidden={!loading || undefined}
      className={cn('tree', !loading && 'tree--drawn', !sway && 'tree--no-sway', className)}
      style={duration}
    >
      <svg viewBox={geometry.viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden className="block h-full w-full">
        <defs>
          {/* The ground is a fade rather than a rule, so the tree stands on something without the
              drawing gaining an edge. */}
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={ground} stopOpacity={0} />
            <stop offset="50%" stopColor={ground} />
            <stop offset="100%" stopColor={ground} stopOpacity={0} />
          </linearGradient>
        </defs>
        <line
          x1={geometry.groundFrom}
          y1={1}
          x2={geometry.groundTo}
          y2={1}
          stroke={`url(#${gradientId})`}
          strokeWidth={1}
        />
        <g className="tree__cycle">
          <g className="tree__sway">
            <circle className="tree__seed" cx={0} cy={-3} r={Math.max(3, rule.w * 0.45)} fill={leafFill} />
            <g fill="none" stroke={stroke} strokeLinecap="round">
              {geometry.segments.map((segment, index) => (
                <path
                  key={index}
                  className={`tree__segment tree__segment--${segment.stage + 1}`}
                  d={segment.d}
                  strokeWidth={segment.w}
                  pathLength={1}
                />
              ))}
            </g>
            <g>{leafElements(chosen, geometry.leaves, leafFill, shape)}</g>
          </g>
        </g>
      </svg>
    </div>
  )
}
