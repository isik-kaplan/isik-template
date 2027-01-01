'use client'

import { usePathname } from 'next/navigation'

import { useCallback, useEffect } from 'react'

import { Painting, paintOn } from '@/components/app/Painting'

import { PAINTINGS } from '@/config/paintings'
import { usePaintings } from '@/lib/PaintingsContext'
import { chance, seedOf } from '@/lib/paint/chance'
import { PIECES, type PieceName, paintPiece } from '@/lib/paint/page'
import type { SeasonChoice } from '@/lib/paint/seasons'
import { cn } from '@/lib/utils'

type Painted = { seed: string; season: SeasonChoice }

function Piece({
  name,
  left = false,
  seed,
  season,
  className,
}: Painted & { name: PieceName; left?: boolean; className: string }) {
  const paint = useCallback(() => paintPiece(name, seed, season), [name, seed, season])
  const { width, height } = PIECES[name]
  return (
    <Painting
      width={width}
      height={height}
      paint={paint}
      className={cn('absolute h-auto', left ? 'left-0 -scale-x-100' : 'right-0', className)}
    />
  )
}

// What globals.css draws in place of a plain color while <html> is marked `data-brushed`.
const STROKES = ['row', 'underline', 'blot'] as const

/** Brush strokes under the title and behind the current page's entry and the person's picture. */
function BrushStrokes({ seed, season }: Painted) {
  useEffect(() => {
    const { dataset, style } = document.documentElement
    const waiting = window.setTimeout(() => {
      for (const name of STROKES) {
        const canvas = Object.assign(document.createElement('canvas'), PIECES[name])
        paintOn(canvas, () => paintPiece(name, seed, season))
        style.setProperty(`--stroke-${name}`, `url(${canvas.toDataURL()})`)
      }
      dataset.brushed = ''
    })
    return () => {
      window.clearTimeout(waiting)
      delete dataset.brushed
      for (const name of STROKES) style.removeProperty(`--stroke-${name}`)
    }
  }, [seed, season])
  return null
}

/** The paint behind a page of the profile or the admin, each address its own. Goes inside a positioned box as tall as
 *  the page. `hangs` lists the pages with nothing at their top right, where a branch can hang in. */
export function PaintedPage({ hangs }: { hangs: readonly string[] }) {
  const { paintings } = usePaintings()
  const seed = usePathname()
  if (!PAINTINGS.on || !paintings.on) return null
  const painted = { seed, season: paintings.season }
  const left = chance(seedOf(seed))() < 0.5
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {paintings.wash && <Piece {...painted} name="wash" className="top-0 w-56 md:w-[27.5rem]" />}
      {hangs.includes(seed) ? (
        <Piece {...painted} name="hanging" className="top-0 hidden w-[27.5rem] lg:block" />
      ) : (
        <Piece {...painted} name="flick" className="top-0 hidden w-[27.5rem] lg:block" />
      )}
      <Piece {...painted} name="rising" left={left} className="bottom-0 w-72 md:w-[30rem]" />
      {/* One is enough beside a branch that hangs in, or on a narrow page. */}
      {!hangs.includes(seed) && (
        <Piece {...painted} name="across" left={!left} className="bottom-0 hidden w-[27.5rem] xl:block" />
      )}
      {paintings.brush && <BrushStrokes {...painted} />}
    </div>
  )
}
