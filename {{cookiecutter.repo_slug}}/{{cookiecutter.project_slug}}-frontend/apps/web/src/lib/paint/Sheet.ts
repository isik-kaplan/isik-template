import { type Box, Shape } from '@/lib/paint/Shape'
import { type Chance, whole } from '@/lib/paint/chance'
import { upTo } from '@/lib/paint/counting'
import { ALL, TILE, WRAP, grain } from '@/lib/paint/grain'
import type { Pigment } from '@/lib/paint/seasons'

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** From 0 at `from` to 1 at `to`, easing in and out. */
function ease(from: number, to: number, value: number) {
  const share = clamp((value - from) / (to - from))
  return share * share * (3 - 2 * share)
}

/** Twice a box blur: near enough to a round one, and as quick at any radius. */
function blurred(source: Float32Array, width: number, height: number, radius: number): Float32Array {
  const share = 1 / (2 * radius + 1)
  const along = (from: Float32Array, lines: number, length: number, line: number, step: number) => {
    const to = new Float32Array(from.length)
    for (const i of upTo(lines)) {
      let sum = 0
      for (const at of upTo(Math.min(radius, length))) sum += from[i * line + at * step]
      for (const at of upTo(length)) {
        if (at + radius < length) sum += from[i * line + (at + radius) * step]
        if (at > radius) sum -= from[i * line + (at - radius - 1) * step]
        to[i * line + at * step] = sum * share
      }
    }
    return to
  }
  const once = (from: Float32Array) => along(along(from, height, width, width, 1), width, height, 1, width)
  return once(once(source))
}

export type Wash = {
  /** How much pigment is in the water. */
  strength?: number
  /** How much it takes off of what it is laid over, from 0 to 1. */
  lift?: number
  /** How unevenly it dries, from 0 to 1. */
  pool?: number
  /** How ragged its edge is. */
  rag?: number
}

/** Watercolor paper: washes go on one over another, and come out as the pixels of a canvas. */
export class Sheet {
  private readonly ink: readonly [Float32Array, Float32Array, Float32Array]
  private readonly cover: Float32Array

  /** `unit` is how large the grain is drawn: 1 for a picture 800 pixels high. */
  constructor(
    readonly width: number,
    readonly height: number,
    private readonly unit: number
  ) {
    const size = width * height
    this.ink = [new Float32Array(size), new Float32Array(size), new Float32Array(size)]
    this.cover = new Float32Array(size)
  }

  /** One wash of two pigments over what `draw` covers, within `box`: darker where it dried at its rim, pooled and
   *  bloomed inside. */
  wash(
    draw: (shape: Shape) => void,
    box: Box,
    first: Pigment,
    second: Pigment,
    rnd: Chance,
    { strength = 1, lift = 0.5, pool = 1, rag = 4 }: Wash
  ) {
    const { unit } = this
    const { cloud, rag: ragged, tooth } = grain()
    const shiftX = whole(rnd, 0, TILE)
    const shiftY = whole(rnd, 0, TILE)
    const bloomAt = 0.52 + rnd() * 0.14
    const left = Math.max(0, Math.floor(box[0] - 6))
    const top = Math.max(0, Math.floor(box[1] - 6))
    const width = Math.min(this.width, Math.ceil(box[2] + 6)) - left
    const height = Math.min(this.height, Math.ceil(box[3] + 6)) - top
    // Off the sheet.
    if (width < 1 || height < 1) return

    const shape = new Shape(left, top, width, height)
    draw(shape)
    const wobble = rag * unit * 4
    const grainAt = (x: number, y: number) =>
      (((top + y) / unit + shiftY) & WRAP) * TILE + (((left + x) / unit + shiftX) & WRAP)
    const torn = new Float32Array(width * height)
    for (const y of upTo(height)) {
      for (const x of upTo(width)) {
        const at = grainAt(x, y)
        const fromX = Math.round(x + (ragged[at] - 0.5) * wobble)
        const fromY = Math.round(y + (ragged[(at + 300 * TILE) & ALL] - 0.5) * wobble)
        if (fromX >= 0 && fromX < width && fromY >= 0 && fromY < height) {
          torn[y * width + x] = shape.on[fromY * width + fromX]
        }
      }
    }
    const near = blurred(torn, width, height, Math.max(1, Math.round(1.6 * unit)))
    const wide = blurred(torn, width, height, Math.max(2, Math.round(11 * unit)))

    for (const y of upTo(height)) {
      for (const x of upTo(width)) {
        const i = y * width + x
        // Its edge is a pixel soft, for having no canvas to smooth it.
        const on = torn[i] * Math.min(1, near[i] * 1.9)
        const at = grainAt(x, y)
        const pooled = cloud[at]
        const bloom = cloud[(at + 217 * TILE + 211) & ALL]
        const past = bloom - bloomAt
        let depth = 0.3 + 1.15 * pool * ease(0.25, 0.85, pooled) + (1 - pool) * 0.4
        if (past > 0) depth *= 0.74
        else if (past > -0.022) depth += 0.32 * (1 + past / 0.022) * pool
        depth += Math.max(0, 1 - near[i]) * 0.95 + Math.max(0, 1 - wide[i]) * 0.26
        depth *= (1 + (tooth[((top + y) & WRAP) * TILE + ((left + x) & WRAP)] - 0.5) * 0.5) * on * strength
        const mix = ease(0.36, 0.64, bloom * 0.75 + pooled * 0.25)
        const to = (top + y) * this.width + left + x
        this.ink.forEach((ink, color) => {
          ink[to] = ink[to] * (1 - lift * on) + depth * (first[color] + (second[color] - first[color]) * mix)
        })
        this.cover[to] += (1 - this.cover[to]) * on
      }
    }
  }

  /** Red, green, blue and alpha: see-through where nothing was painted, and where the paint is thin. */
  pixels(): Uint8ClampedArray<ArrayBuffer> {
    const { tooth } = grain()
    const out = new Uint8ClampedArray(this.width * this.height * 4)
    this.cover.forEach((cover, i) => {
      if (cover === 0) return
      const x = i % this.width
      const y = Math.floor(i / this.width)
      const slope = tooth[(y & WRAP) * TILE + (x & WRAP)] - tooth[((y + 2) & WRAP) * TILE + ((x + 2) & WRAP)]
      const light = this.ink.map((ink) => Math.min(1, (1 + slope * 0.06) * Math.exp(-ink[i])))
      // On white this is the color itself; on a dark page the thin paint lets the page through, and doesn't glare.
      const body = Math.min(1, 1.7 * (1 - Math.min(...light)))
      light.forEach((value, color) => {
        out[i * 4 + color] = 255 * (1 - (1 - value) / body)
      })
      out[i * 4 + 3] = cover * body * 255
    })
    return out
  }
}
