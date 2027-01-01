'use client'

import { useCallback, useId } from 'react'

import { Painting } from '@/components/app/Painting'

import { Season, type SeasonChoice } from '@/lib/paint/seasons'
import { paintTree } from '@/lib/paint/tree'

export { Season }

/**
 * A whole tree in watercolor, from its roots to its crown, see-through around it. `Tree` is the drawn one, for an empty
 * list or while something loads; this one is a picture to give room to.
 *
 * `seed` says which tree: the same text always paints the same one. Left out, it goes by where the component sits on the
 * page. `season` left out is `Season.RANDOM`, which goes by the seed.
 */
export function PaintedTree({
  seed,
  season = Season.RANDOM,
  width = 560,
  height = 640,
  className,
}: {
  seed?: string
  season?: SeasonChoice
  /** In pixels; `className` sizes it on the page. */
  width?: number
  height?: number
  className?: string
}) {
  const id = useId()
  const grown = seed ?? id
  const paint = useCallback(() => paintTree({ seed: grown, season, width, height }), [grown, season, width, height])
  return <Painting width={width} height={height} paint={paint} className={className} />
}
