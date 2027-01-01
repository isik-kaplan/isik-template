'use client'

import { useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

/** Puts a picture on a canvas of its size. */
export function paintOn(canvas: HTMLCanvasElement, paint: () => Uint8ClampedArray<ArrayBuffer>) {
  const { width, height } = canvas
  canvas.getContext('2d')?.putImageData(new ImageData(paint(), width, height), 0, 0)
}

/** A picture worked out in the browser: nothing for a screen reader, and nothing to click. Hand it the same `paint`
 *  until the picture changes, or it is painted again. */
export function Painting({
  width,
  height,
  paint,
  className,
}: {
  width: number
  height: number
  paint: () => Uint8ClampedArray<ArrayBuffer>
  className?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const shown = canvas.current!
    // After the page itself is shown, since a picture takes a moment.
    const waiting = window.setTimeout(() => paintOn(shown, paint))
    return () => window.clearTimeout(waiting)
  }, [paint, width, height])
  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      aria-hidden="true"
      className={cn('pointer-events-none', className)}
    />
  )
}
